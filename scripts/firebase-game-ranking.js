import { app, auth, authReady, onAuthStateChanged } from "/scripts/firebase-client.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

await authReady;
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });

function safeName(user) {
  const displayName = (user?.displayName || "").trim().replace(/\s+/g, " ").slice(0, 20);
  return displayName || `플레이어-${user.uid.slice(0, 6)}`;
}

function setRankingStatus(element, message, tone = "normal") {
  if (!element) return;
  element.textContent = message;
  element.dataset.tone = tone;
}

function withTimeout(promise, timeoutMs = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      window.setTimeout(() => {
        const error = new Error("Firebase 요청 시간이 초과됐습니다.");
        error.code = "firestore-timeout";
        reject(error);
      }, timeoutMs);
    })
  ]);
}

function emptyRow(text) {
  const item = document.createElement("li");
  item.className = "gm-empty";
  item.textContent = text;
  return item;
}

// Rows are styled by <game-rank> in scripts/game-ui.js.
function renderRanking(list, snapshot, currentUid) {
  if (!list) return;
  list.replaceChildren();
  if (snapshot.empty) {
    list.append(emptyRow("아직 등록된 기록이 없습니다. 첫 번째 주인공이 되어 보세요!"));
    return;
  }
  snapshot.docs.forEach((scoreDoc, index) => {
    const data = scoreDoc.data();
    const row = document.createElement("li");
    if (scoreDoc.id === currentUid) row.className = "gm-me";
    const rank = document.createElement("strong");
    rank.textContent = `${index + 1}`;
    const name = document.createElement("span");
    name.textContent = String(data.displayName || "플레이어");
    const result = document.createElement("b");
    result.textContent = `${Number(data.score || 0).toLocaleString("ko-KR")}점`;
    row.append(rank, name, result);
    list.append(row);
  });
}

export function initializeGameRanking({ gameId, gameName }) {
  const list = document.getElementById("firebaseRankingList");
  const status = document.getElementById("firebaseRankingStatus");
  let currentUser = null;
  let latestScore = null;

  const rankingQuery = query(
    collection(db, "gameRankings", gameId, "players"),
    orderBy("score", "desc"),
    limit(10)
  );

  async function refreshRanking() {
    try {
      const snapshot = await withTimeout(getDocs(rankingQuery));
      renderRanking(list, snapshot, currentUser?.uid || "");
    } catch (error) {
      console.error(`[${gameId}] 순위를 불러오지 못했습니다.`, error);
      if (error.code === "permission-denied") {
        // The game is not in the deployed firestore.rules yet.
        list?.replaceChildren(emptyRow("이 게임의 온라인 순위는 준비 중입니다."));
        setRankingStatus(status, "");
        return;
      }
      list?.replaceChildren(emptyRow(error.code === "firestore-timeout"
        ? "온라인 순위 서버에 연결하지 못했습니다."
        : "온라인 순위를 불러올 수 없습니다."));
      setRankingStatus(status, "순위 서버가 응답하지 않습니다. 잠시 뒤 다시 열어 주세요.", "error");
    }
  }
  refreshRanking();

  async function saveBestScore(result) {
    latestScore = result;
    if (!currentUser) {
      setRankingStatus(status, "로그인하면 이 점수를 순위에 올릴 수 있습니다.");
      return;
    }

    const normalizedScore = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(result.score) || 0)));
    const normalizedWave = Math.max(0, Math.min(1_000_000, Math.floor(Number(result.wave) || 0)));
    if (normalizedScore <= 0) return;

    try {
      await withTimeout(currentUser.getIdToken());
      const playerRef = doc(db, "gameRankings", gameId, "players", currentUser.uid);
      const previous = await withTimeout(getDoc(playerRef));
      if (previous.exists() && Number(previous.data().score || 0) >= normalizedScore) {
        setRankingStatus(status, "순위에 올라간 내 최고 점수가 더 높습니다.");
        return;
      }
      await withTimeout(setDoc(playerRef, {
        displayName: safeName(currentUser),
        gameId,
        score: normalizedScore,
        wave: normalizedWave,
        updatedAt: serverTimestamp()
      }));
      setRankingStatus(status, `${gameName} 최고 점수 ${normalizedScore.toLocaleString("ko-KR")}점이 저장됐습니다.`, "success");
      await refreshRanking();
    } catch (error) {
      console.error(`[${gameId}] 점수를 저장하지 못했습니다.`, error);
      setRankingStatus(status, "점수를 순위에 올리지 못했습니다. 다음 판에 다시 시도합니다.", "error");
    }
  }

  const scoreHandler = (event) => {
    if (event.detail?.gameId !== gameId) return;
    saveBestScore(event.detail);
  };
  window.addEventListener("partygame:score", scoreHandler);

  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    const card = list?.closest("game-rank");
    if (card) card.dataset.user = user ? "1" : "0";
    setRankingStatus(status, user
      ? `${safeName(user)} 계정으로 최고 점수를 저장합니다.`
      : "로그인하면 내 최고 점수가 순위에 올라갑니다.");
    if (latestScore && user) saveBestScore(latestScore);
    else if (user) refreshRanking();
  });

  window.addEventListener("pagehide", () => {
    window.removeEventListener("partygame:score", scoreHandler);
  }, { once: true });
}
