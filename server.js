const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const fs = require("fs");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const players = new Map();
const WORLD = { width: 1800, height: 1200 };
// =====================================
// 소원나무 데이터 저장
// =====================================

const WISH_DIR = process.env.WISH_DATA_DIR || path.join(__dirname, "data");
const WISH_FILE = path.join(WISH_DIR, "wishes.json");

if (!fs.existsSync(WISH_DIR)) {
  fs.mkdirSync(WISH_DIR, { recursive: true });
}

let wishData = {
  wishes: [],
  dailyByBrowser: {}
};

try {
  if (fs.existsSync(WISH_FILE)) {
    wishData = JSON.parse(fs.readFileSync(WISH_FILE, "utf8"));
  }
} catch (error) {
  console.error("소원 데이터 불러오기 실패:", error);
}

function saveWishes() {
  fs.writeFileSync(WISH_FILE, JSON.stringify(wishData, null, 2));
}

// 한국 시간 기준 날짜
function getKoreaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = {};
  parts.forEach(part => values[part.type] = part.value);

  return `${values.year}-${values.month}-${values.day}`;
}

function safeName(value) {
  return String(value || "탐험가").replace(/[<>]/g, "").trim().slice(0, 16) || "탐험가";
}

io.on("connection", (socket) => {
  const spawn = {
    x: 200 + Math.random() * 1400,
    y: 160 + Math.random() * 880
  };
  const player = {
    id: socket.id,
    name: "탐험가",
    x: spawn.x,
    y: spawn.y,
    color: Math.floor(Math.random() * 0xffffff)
  };
  players.set(socket.id, player);
  socket.emit("welcome", { selfId: socket.id, players: [...players.values()], world: WORLD });
  socket.broadcast.emit("playerJoined", player);

  socket.on("setName", (name) => {
    const p = players.get(socket.id);
    if (!p) return;
    p.name = safeName(name);
    io.emit("playerUpdated", p);
  });

  socket.on("move", (pos) => {
    const p = players.get(socket.id);
    if (!p || !pos) return;
    const x = Number(pos.x), y = Number(pos.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    p.x = Math.max(24, Math.min(WORLD.width - 24, x));
    p.y = Math.max(24, Math.min(WORLD.height - 24, y));
    socket.broadcast.emit("playerMoved", { id: p.id, x: p.x, y: p.y });
  });

  socket.on("chat", (message) => {
    const p = players.get(socket.id);
    if (!p) return;
    const text = String(message || "").trim().slice(0, 180);
    if (!text) return;
    io.emit("chat", { id: p.id, name: p.name, text, at: Date.now() });
  });
    // =====================================
  // 소원 목록 전송
  // =====================================

  socket.on("getWishes", () => {
    socket.emit("wishList", wishData.wishes);
  });


  // =====================================
  // 소원 작성
  // =====================================

  socket.on("addWish", (data) => {

    const p = players.get(socket.id);

    if (!p || !data) return;

    const browserId = String(data.browserId || "");
    const text = String(data.text || "").trim().slice(0, 100);

    // 브라우저 ID 검사
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(browserId)) {
      socket.emit("wishResult", {
        success: false,
        message: "브라우저 정보를 확인할 수 없습니다."
      });
      return;
    }

    if (!text) {
      socket.emit("wishResult", {
        success: false,
        message: "소원 내용을 입력해 주세요."
      });
      return;
    }

    const today = getKoreaDate();

    // 하루 한 번 작성 제한
    if (wishData.dailyByBrowser[browserId] === today) {
      socket.emit("wishResult", {
        success: false,
        message: "오늘은 이미 소원을 작성했습니다."
      });
      return;
    }

    const wish = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: p.name,
      text,
      date: today
    };

    wishData.wishes.push(wish);
    wishData.dailyByBrowser[browserId] = today;

    saveWishes();

    // 모든 접속자에게 실시간 공유
    io.emit("wishAdded", wish);

    socket.emit("wishResult", {
      success: true,
      message: "소원이 나무에 걸렸습니다."
    });
  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    io.emit("playerLeft", socket.id);
  });
});

const port = process.env.PORT || 3000;

server.listen(port, "0.0.0.0", () => {
    console.log(`MY WORLD running on port ${port}`);
});
