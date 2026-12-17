/**
 * Cloudflare Worker para o Site Oficial TKST.
 * - Serve todos os arquivos estaticos via env.ASSETS
 * - Expoe GET /api/ranking consumindo os nos publicos de sincronizacao do app TKST Alunos
 *   e aplicando exatamente a regra oficial do Ranking de Simulados dos Kyus (sem vazar dados privados).
 */

const TKST_ALUNOS_SYNC_BASE = "https://tkst-alunos.pages.dev/api/firebase/sync_state";
const SITE_SUPABASE_URL = "https://iqigfocjlcnppfibtvat.supabase.co";
const SITE_SUPABASE_ANON_KEY = "sb_publishable_XUqZCZOC_Cgy-6Lf0uRuGA_ztDLuEWi";
const FRESH_CACHE_SECONDS = 10;

function withTimeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

function toList(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") return Object.values(raw);
  return [];
}

function normalizeName(val) {
  return String(val || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function roundRankingPoints(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

function resolveKyuRankOrder(belt, kyu) {
  if (kyu !== undefined && kyu !== null && String(kyu).trim() !== "") {
    const kStr = String(kyu).toLowerCase().trim();
    if (kStr === "all" || kStr === "geral") return null;
    const n = parseInt(kStr, 10);
    if (!Number.isNaN(n)) return n;
  }
  const s = String(belt || "").toLowerCase();
  if (!s || s === "all" || s === "geral" || s.includes("simulado geral")) return null;
  const kyuMatch = s.match(/([1-7])\s*[ºo°]?\s*kyu/i);
  if (kyuMatch) return parseInt(kyuMatch[1], 10);
  const paraMatch = s.match(/para\s+(branca|amarela|vermelha|laranja|verde|roxa|marrom|preta)/i);
  const target = paraMatch ? paraMatch[1] : s;
  if (target.includes("branca")) return 7;
  if (target.includes("amarela")) return 6;
  if (target.includes("vermelha")) return 5;
  if (target.includes("laranja")) return 4;
  if (target.includes("verde")) return 3;
  if (target.includes("roxa")) return 2;
  if (target.includes("marrom")) return 1;
  if (s.includes("sandan") || s.includes("3º dan") || s.includes("3 dan")) return -2;
  if (s.includes("nidan") || s.includes("2º dan") || s.includes("2 dan")) return -1;
  if (s.includes("preta") || s.includes("shodan") || s.includes("dan")) return 0;
  return null;
}

function getRankingAttemptWeight(studentBelt, studentKyu, attemptBelt, attemptKyu) {
  const studentOrder = resolveKyuRankOrder(studentBelt, studentKyu);
  const attemptOrder = resolveKyuRankOrder(attemptBelt, attemptKyu);
  if (studentOrder === null || attemptOrder === null) return 1;
  const diff = attemptOrder - studentOrder;
  if (diff <= 0) return 1;
  if (diff === 1) return 0.5;
  return 0.25;
}

function normalizeBelt(belt, kyu) {
  if (kyu !== undefined && kyu !== null && String(kyu).trim() !== "") {
    const kStr = String(kyu).toLowerCase().trim();
    if (kStr === "all" || kStr === "geral") return "all";
    const n = parseInt(kStr, 10);
    if (!Number.isNaN(n) && n >= 1 && n <= 7) return `kyu_${n}`;
  }
  return String(belt || "").toLowerCase().trim();
}

function isKyuCandidate(belt, kyu, _role, username) {
  if (String(username || "").toLowerCase().trim() === "irons365") return false;
  const b = String(belt || "").toLowerCase();
  if (
    b.includes("preta") ||
    b.includes("dan") ||
    b.includes("sensei") ||
    b.includes("shodan") ||
    b.includes("nidan") ||
    b.includes("sandan") ||
    b.includes("yondan") ||
    b.includes("godan") ||
    b.includes("master")
  ) {
    return false;
  }
  if (kyu !== undefined && kyu !== null && String(kyu).trim() !== "" && String(kyu).toLowerCase().trim() !== "all") {
    const kNum = Number(kyu);
    if (!Number.isNaN(kNum) && kNum <= 0) return false;
  }
  return true;
}

async function fetchSyncNode(nodePath) {
  try {
    const res = await fetch(`${TKST_ALUNOS_SYNC_BASE}/${nodePath}?ts=${Date.now()}`, {
      cache: "no-store",
      signal: withTimeoutSignal(12000),
      headers: {
        "User-Agent": "TKST-Site-Worker/1.0",
        "Accept": "application/json"
      }
    });
    if (!res.ok) return { ok: false, data: null };
    const data = await res.json().catch(() => null);
    return { ok: true, data };
  } catch {
    return { ok: false, data: null };
  }
}

function computeKyuRanking({
  studentsRaw,
  submissionsRaw,
  progressRaw,
  deletedStudentIdsRaw,
  deletedQuizSubIdsRaw,
  rankingResetAtRaw,
  rankingPausedRaw,
  rankingPausedAtRaw,
  studentRolesRaw
}) {
  const rolesMap = studentRolesRaw && typeof studentRolesRaw === "object" ? studentRolesRaw : {};
  const students = toList(studentsRaw).filter(Boolean).map((s) => {
    const roleRec = s.id ? rolesMap[s.id] : null;
    if (roleRec && roleRec.role && Number(roleRec.roleUpdatedAt || 0) >= Number(s.roleUpdatedAt || s.updatedAt || 0)) {
      return { ...s, role: roleRec.role === "admin" ? "admin" : "aluno" };
    }
    return s;
  });

  const submissions = toList(submissionsRaw).filter(Boolean);
  const allProgress = progressRaw && typeof progressRaw === "object" ? progressRaw : {};
  const deletedStudentSet = new Set(toList(deletedStudentIdsRaw).map((id) => String(id || "").trim()).filter(Boolean));
  const deletedQuizSubIds = toList(deletedQuizSubIdsRaw).map((id) => String(id || "").trim()).filter(Boolean);
  const deletedQuizSubIdSet = new Set(deletedQuizSubIds);

  const isScoreDeleted = (item, ownerKeys) => {
    if (!item || typeof item !== "object") return false;
    if (item.id && deletedQuizSubIdSet.has(String(item.id).trim())) return true;
    const itemTime = new Date(item.date || 0).getTime();
    if (!itemTime || Number.isNaN(itemTime) || !Array.isArray(ownerKeys)) return false;

    for (const rawDelId of deletedQuizSubIds) {
      const m = rawDelId.match(/^(?:quiz_(?:std|rec|scans|scanp)_(.+?)_(\d+)|legacy_(.+?)_[a-z0-9]+)_(\d{12,})$/);
      if (m) {
        const owner = (m[1] || m[3] || "").toLowerCase().trim();
        const ts = Number(m[4]);
        if (ownerKeys.some((k) => String(k || "").toLowerCase().trim() === owner) && Math.abs(itemTime - ts) <= 2000) {
          return true;
        }
      }
    }
    return false;
  };

  const allStudentsByKey = new Map();
  const studentsMapFast = new Map();
  students.forEach((s) => {
    if (s.id) {
      allStudentsByKey.set(s.id, s);
      studentsMapFast.set(s.id, s);
    }
    if (s.username) {
      const u = s.username.toLowerCase().trim();
      studentsMapFast.set(s.username, s);
      if (u && u !== "aluno") {
        allStudentsByKey.set(u, s);
        studentsMapFast.set(u, s);
      }
    }
  });

  const rankingResetTime = rankingResetAtRaw ? new Date(rankingResetAtRaw).getTime() : 0;
  const rankingPaused = Boolean(rankingPausedRaw === true || rankingPausedRaw === "true");
  const rankingPausedTime = rankingPaused && rankingPausedAtRaw ? new Date(rankingPausedAtRaw).getTime() : 0;

  const studentMap = new Map();
  const studentKeyByUser = new Map();
  const studentKeyByName = new Map();

  const registerStudentCandidate = (key, data) => {
    if (!key || !data) return;
    studentMap.set(key, data);
    const u = (data.username || "").toLowerCase().trim();
    const n = normalizeName(data.fullName);
    if (u && u !== "aluno" && !studentKeyByUser.has(u)) studentKeyByUser.set(u, key);
    if (n && n !== "aluno" && n !== "aluno tkst" && !studentKeyByName.has(n)) studentKeyByName.set(n, key);
  };

  const resolveStudentMapKey = (id, username, name) => {
    if (id && studentMap.has(id)) return id;
    const u = (username || "").toLowerCase().trim();
    if (u && studentKeyByUser.has(u)) return studentKeyByUser.get(u);
    const n = normalizeName(name);
    if (n && studentKeyByName.has(n)) return studentKeyByName.get(n);
    return null;
  };

  students.forEach((s) => {
    if (deletedStudentSet.has(s.id) || !isKyuCandidate(s.currentBelt, s.currentKyu, s.role, s.username)) return;
    registerStudentCandidate(s.id, {
      id: s.id,
      fullName: (s.name || "Aluno").trim(),
      username: s.username || "",
      dojo: (s.dojo || "TKST").replace(/^TKST\s+/i, ""),
      currentBelt: s.currentBelt || "Faixa Branca",
      currentKyu: s.currentKyu !== undefined ? s.currentKyu : 7
    });
  });

  submissions.forEach((sub) => {
    if (sub.id && deletedQuizSubIdSet.has(sub.id)) return;
    if (sub.studentId && deletedStudentSet.has(sub.studentId)) return;
    const subUserLow = (sub.studentUsername || "").toLowerCase().trim();
    const knownStudent = (sub.studentId && allStudentsByKey.get(sub.studentId)) || (subUserLow && allStudentsByKey.get(subUserLow)) || null;
    if (knownStudent && !isKyuCandidate(knownStudent.currentBelt, knownStudent.currentKyu, knownStudent.role, knownStudent.username)) return;
    if (!knownStudent && !isKyuCandidate(sub.studentBelt, sub.studentKyu, "", sub.studentUsername)) return;
    if (resolveStudentMapKey(sub.studentId, sub.studentUsername, sub.studentName)) return;

    const key = sub.studentId || sub.studentUsername || sub.studentName;
    if (key) {
      registerStudentCandidate(key, {
        id: sub.studentId || key,
        fullName: (sub.studentName || sub.studentUsername || "Aluno").trim(),
        username: sub.studentUsername || "",
        dojo: "TKST",
        currentBelt: (knownStudent && knownStudent.currentBelt) || sub.studentBelt || "Faixa Branca",
        currentKyu: (knownStudent && knownStudent.currentKyu !== undefined) ? knownStudent.currentKyu : (sub.studentKyu !== undefined ? sub.studentKyu : 7)
      });
    }
  });

  Object.keys(allProgress).forEach((uid) => {
    if (deletedStudentSet.has(uid)) return;
    const prog = allProgress[uid];
    if (!prog || !Array.isArray(prog.quizScores) || prog.quizScores.length === 0) return;
    if (resolveStudentMapKey(uid, uid, "")) return;
    const matchingStudent = students.find((s) => s.id === uid || (s.username || "").toLowerCase().trim() === uid.toLowerCase().trim());
    if (matchingStudent && !isKyuCandidate(matchingStudent.currentBelt, matchingStudent.currentKyu, matchingStudent.role, matchingStudent.username)) return;
    const sampleScore = prog.quizScores[prog.quizScores.length - 1] || {};
    const belt = (matchingStudent && matchingStudent.currentBelt) || sampleScore.beltLevel || "Faixa Branca";
    const kyu = (matchingStudent && matchingStudent.currentKyu !== undefined) ? matchingStudent.currentKyu : sampleScore.beltKyu;
    if (!isKyuCandidate(belt, kyu, matchingStudent ? matchingStudent.role : "", matchingStudent ? matchingStudent.username : uid)) return;

    registerStudentCandidate(uid, {
      id: (matchingStudent && matchingStudent.id) || uid,
      fullName: (matchingStudent && matchingStudent.name) || uid,
      username: (matchingStudent && matchingStudent.username) || uid,
      dojo: matchingStudent && matchingStudent.dojo ? matchingStudent.dojo.replace(/^TKST\s+/i, "") : "TKST",
      currentBelt: belt,
      currentKyu: kyu !== undefined ? kyu : 7
    });
  });

  const subsByIdMap = new Map();
  const subsByUserMap = new Map();
  const subsByNameMap = new Map();

  submissions.forEach((sub) => {
    const subId = (sub.studentId || "").trim();
    if (subId) {
      if (!subsByIdMap.has(subId)) subsByIdMap.set(subId, []);
      subsByIdMap.get(subId).push(sub);
    }
    const u = (sub.studentUsername || "").toLowerCase().trim();
    if (u) {
      if (!subsByUserMap.has(u)) subsByUserMap.set(u, []);
      subsByUserMap.get(u).push(sub);
    }
    const n = normalizeName(sub.studentName);
    if (n) {
      if (!subsByNameMap.has(n)) subsByNameMap.set(n, []);
      subsByNameMap.get(n).push(sub);
    }
  });

  const leaderboard = Array.from(studentMap.values()).map((student) => {
    let totalCorrect = 0;
    let totalWrong = 0;
    let testsTaken = 0;

    const normStdName = normalizeName(student.fullName);
    const normStdUser = (student.username || "").toLowerCase().trim();
    const matchedSubsSet = new Set();

    const canAttach = (s) => {
      if (!s || (s.id && deletedQuizSubIdSet.has(s.id))) return false;
      return !s.studentId || s.studentId === student.id || !allStudentsByKey.has(s.studentId);
    };

    if (student.id && subsByIdMap.has(student.id)) {
      subsByIdMap.get(student.id).forEach((s) => {
        if (!s.id || !deletedQuizSubIdSet.has(s.id)) matchedSubsSet.add(s);
      });
    }
    if (student.username) {
      if (subsByIdMap.has(student.username)) {
        subsByIdMap.get(student.username).forEach((s) => { if (canAttach(s)) matchedSubsSet.add(s); });
      }
      if (subsByUserMap.has(normStdUser)) {
        subsByUserMap.get(normStdUser).forEach((s) => { if (canAttach(s)) matchedSubsSet.add(s); });
      }
    }
    if (normStdName && subsByNameMap.has(normStdName)) {
      subsByNameMap.get(normStdName).forEach((s) => { if (canAttach(s)) matchedSubsSet.add(s); });
    }

    const rawStudentObj = (student.id && studentsMapFast.get(student.id)) || (normStdUser && studentsMapFast.get(normStdUser));
    const scoreOwnerKeys = [student.id, student.username, normStdUser].filter(Boolean);
    const directScores = [];
    const seenArrays = new Set();

    [
      rawStudentObj && rawStudentObj.quizScores,
      allProgress[student.id] && allProgress[student.id].quizScores,
      student.username && allProgress[student.username] && allProgress[student.username].quizScores,
      normStdUser && allProgress[normStdUser] && allProgress[normStdUser].quizScores
    ].forEach((arr) => {
      if (Array.isArray(arr) && !seenArrays.has(arr)) {
        seenArrays.add(arr);
        arr.forEach((item) => {
          if (item && !isScoreDeleted(item, scoreOwnerKeys)) directScores.push(item);
        });
      }
    });

    const uniqueScores = [];
    [...matchedSubsSet, ...directScores].forEach((item) => {
      if (!item || isScoreDeleted(item, scoreOwnerKeys)) return;
      const score = typeof item.score === "number" ? item.score : 0;
      const total = typeof item.total === "number" ? item.total : 10;
      const belt = normalizeBelt(item.beltLevel || item.beltKyu, item.beltKyu);
      const itemTime = new Date(item.date || 0).getTime();

      const matchIdx = uniqueScores.findIndex((u) => {
        if (u.id && item.id && String(u.id) === String(item.id)) return true;
        const uBelt = normalizeBelt(u.beltLevel || u.beltKyu, u.beltKyu);
        return (belt && uBelt ? uBelt === belt : true) && u.score === score && u.total === total && Math.abs(u._t - itemTime) <= 60000;
      });

      if (matchIdx === -1) {
        uniqueScores.push({
          score,
          total,
          _t: itemTime,
          id: item.id,
          beltLevel: item.beltLevel,
          beltKyu: item.beltKyu
        });
      }
    });

    uniqueScores.forEach((item) => {
      if (rankingResetTime > 0 && item._t <= rankingResetTime) return;
      if (rankingPaused && rankingPausedTime > 0 && item._t > rankingPausedTime) return;
      const wrong = Math.max(0, item.total - item.score);
      const weight = getRankingAttemptWeight(
        student.currentBelt,
        student.currentKyu,
        item.beltLevel || item.beltKyu,
        item.beltKyu
      );
      const weightedCorrect = roundRankingPoints(item.score * weight);
      totalCorrect = roundRankingPoints(totalCorrect + weightedCorrect);
      totalWrong += wrong;
      testsTaken += 1;
    });

    return {
      name: student.fullName,
      belt: student.currentBelt || "Faixa Branca",
      dojo: student.dojo || "TKST",
      points: roundRankingPoints(totalCorrect - totalWrong),
      correct: totalCorrect,
      wrong: totalWrong,
      testsTaken
    };
  });

  const activeRanked = leaderboard.filter((item) => item.testsTaken > 0 && item.points > 0);
  activeRanked.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.correct !== a.correct) return b.correct - a.correct;
    return b.testsTaken - a.testsTaken;
  });

  const top10 = activeRanked.slice(0, 10).map((item, idx) => ({
    rank: idx + 1,
    ...item
  }));

  return {
    ok: true,
    rankingPaused,
    totalRanked: activeRanked.length,
    updatedAt: new Date().toISOString(),
    top10
  };
}

function buildJsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

async function handleRankingApi(request, ctx) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS"
      }
    });
  }

  const url = new URL(request.url);
  let cache = null;
  let freshCacheKey = null;
  let backupCacheKey = null;
  try {
    cache = caches.default;
    freshCacheKey = new Request(`${url.origin}/__ranking_fresh_v2`, { method: "GET" });
    backupCacheKey = new Request(`${url.origin}/__ranking_backup_v2`, { method: "GET" });
    const cachedFresh = await cache.match(freshCacheKey);
    if (cachedFresh) {
      return new Response(cachedFresh.body, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }
  } catch {
    cache = null;
  }

  try {
    // Limita a <= 5 conexoes simultaneas para respeitar o limite de concorrencia do Cloudflare Workers
    const [studentsRes, submissionsRes, progressRes, delStdRes, delSubRes] = await Promise.all([
      fetchSyncNode("students.json"),
      fetchSyncNode("quiz_submissions.json"),
      fetchSyncNode("progress.json"),
      fetchSyncNode("deletedStudentIds.json"),
      fetchSyncNode("deletedQuizSubIds.json")
    ]);

    const [resetRes, pausedRes, pausedAtRes, rolesRes] = await Promise.all([
      fetchSyncNode("kyu_ranking_reset_at.json"),
      fetchSyncNode("kyu_ranking_paused.json"),
      fetchSyncNode("kyu_ranking_paused_at.json"),
      fetchSyncNode("student_roles.json")
    ]);

    if (!studentsRes.ok && !submissionsRes.ok) {
      throw new Error("Fontes principais do ranking indisponiveis.");
    }

    const payload = computeKyuRanking({
      studentsRaw: studentsRes.data,
      submissionsRaw: submissionsRes.data,
      progressRaw: progressRes.data,
      deletedStudentIdsRaw: delStdRes.data,
      deletedQuizSubIdsRaw: delSubRes.data,
      rankingResetAtRaw: resetRes.data,
      rankingPausedRaw: pausedRes.data,
      rankingPausedAtRaw: pausedAtRes.data,
      studentRolesRaw: rolesRes.data
    });

    if (cache && freshCacheKey && backupCacheKey && ctx?.waitUntil) {
      const freshEntry = new Response(JSON.stringify(payload), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": `public, max-age=${FRESH_CACHE_SECONDS}`
        }
      });
      const backupEntry = new Response(JSON.stringify({ ...payload, stale: true }), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=3600"
        }
      });
      ctx.waitUntil(Promise.all([cache.put(freshCacheKey, freshEntry), cache.put(backupCacheKey, backupEntry)]));
    }

    return buildJsonResponse(payload, 200);
  } catch (err) {
    if (cache && backupCacheKey) {
      try {
        const backupRes = await cache.match(backupCacheKey);
        if (backupRes) {
          return new Response(backupRes.body, {
            status: 200,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Access-Control-Allow-Origin": "*",
              "Cache-Control": "no-store, no-cache, must-revalidate",
              "X-Content-Type-Options": "nosniff"
            }
          });
        }
      } catch {
        // Ignora erro de cache e segue para fallback 502
      }
    }

    return buildJsonResponse(
      { ok: false, error: err?.message || "Falha ao carregar ranking." },
      502
    );
  }
}

function formatStudentGraduacao(graduacaoAtual, kyuDanAtual) {
  const g = String(graduacaoAtual || "").trim();
  const k = String(kyuDanAtual || "").trim();
  if (!g) return k || "Em formação";
  const base = /^faixa\b/i.test(g) ? g : `Faixa ${g}`;
  return k ? `${base} (${k})` : base;
}

async function verifyMasterAdminToken(request) {
  const authHeader = request.headers.get("Authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Token de acesso administrativo ausente." };
  }

  try {
    const userRes = await fetch(`${SITE_SUPABASE_URL}/auth/v1/user`, {
      signal: withTimeoutSignal(8000),
      headers: {
        apikey: SITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    });
    if (!userRes.ok) {
      return { ok: false, status: 401, error: "Sessão administrativa inválida ou expirada." };
    }
    const userData = await userRes.json().catch(() => null);
    const email = String(userData?.email || "").trim().toLowerCase();
    if (!email) {
      return { ok: false, status: 401, error: "Usuário administrativo sem e-mail válido." };
    }

    const adminRes = await fetch(
      `${SITE_SUPABASE_URL}/rest/v1/administradores?email=eq.${encodeURIComponent(email)}&select=nivel,ativo&limit=1`,
      {
        signal: withTimeoutSignal(8000),
        headers: {
          apikey: SITE_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`
        }
      }
    );
    if (!adminRes.ok) {
      return { ok: false, status: 403, error: "Não foi possível confirmar permissão de Mestre." };
    }
    const rows = await adminRes.json().catch(() => []);
    const adminRow = Array.isArray(rows) ? rows[0] : null;
    if (!adminRow || adminRow.ativo !== true || adminRow.nivel !== "master") {
      return { ok: false, status: 403, error: "Acesso restrito ao Mestre Principal." };
    }
    return { ok: true, email };
  } catch {
    return { ok: false, status: 502, error: "Falha ao validar sessão administrativa." };
  }
}

async function handleDojobookStudentsApi(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type"
      }
    });
  }

  if (request.method !== "GET") {
    return buildJsonResponse({ ok: false, error: "Método não permitido." }, 405);
  }

  const auth = await verifyMasterAdminToken(request);
  if (!auth.ok) {
    return buildJsonResponse({ ok: false, error: auth.error }, auth.status);
  }

  const dbUrl = String(env?.DOJOBOOK_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const dbKey = String(env?.DOJOBOOK_SUPABASE_SERVICE_KEY || "").trim();
  if (!dbUrl || !dbKey) {
    return buildJsonResponse(
      { ok: false, error: "Integração com o app TKST Dojô não configurada no servidor." },
      503
    );
  }

  try {
    const queryUrl =
      `${dbUrl}/rest/v1/alunos` +
      `?ativo=is.true&select=id,nome,graduacao_atual,kyu_dan_atual,foto_url,dojos(nome)&order=nome.asc&limit=500`;

    const res = await fetch(queryUrl, {
      signal: withTimeoutSignal(12000),
      headers: {
        apikey: dbKey,
        Authorization: `Bearer ${dbKey}`,
        Accept: "application/json"
      }
    });

    if (!res.ok) {
      return buildJsonResponse(
        { ok: false, error: `Falha ao consultar o TKST Dojô (HTTP ${res.status}).` },
        502
      );
    }

    const rawRows = await res.json().catch(() => []);
    const students = (Array.isArray(rawRows) ? rawRows : [])
      .filter((row) => row && row.id && row.nome)
      .map((row) => {
        const dojoObj = Array.isArray(row.dojos) ? row.dojos[0] : row.dojos;
        return {
          id: String(row.id),
          nome: String(row.nome || "").trim(),
          dojo: String(dojoObj?.nome || "").trim() || "TKST",
          graduacao: formatStudentGraduacao(row.graduacao_atual, row.kyu_dan_atual),
          fotoUrl: String(row.foto_url || "").trim()
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return buildJsonResponse({ ok: true, total: students.length, students }, 200);
  } catch {
    return buildJsonResponse(
      { ok: false, error: "Erro de conexão ao consultar os alunos do TKST Dojô." },
      502
    );
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/ranking") {
      return handleRankingApi(request, ctx);
    }
    if (url.pathname === "/api/dojobook-alunos") {
      return handleDojobookStudentsApi(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
