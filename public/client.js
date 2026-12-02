
/* =========================================
   MY WORLD - CLIENT.JS
   PC 키보드 + 모바일 아날로그 조이스틱
========================================= */


/* =========================================
   모바일 조이스틱
========================================= */

const touchMove = {
    x: 0,
    y: 0
};

const joystickBase = document.getElementById("joystick-base");
const joystickKnob = document.getElementById("joystick-knob");

if (joystickBase && joystickKnob) {

    let activePointer = null;

    function resetJoystick() {
        touchMove.x = 0;
        touchMove.y = 0;

        joystickKnob.style.transform =
            "translate(-50%, -50%)";

        activePointer = null;
    }

    function moveJoystick(event) {

        if (activePointer !== event.pointerId) return;

        const rect = joystickBase.getBoundingClientRect();

        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        let dx = event.clientX - centerX;
        let dy = event.clientY - centerY;

        const maxDistance = rect.width * 0.32;
        const distance = Math.hypot(dx, dy);

        if (distance > maxDistance) {
            dx = dx / distance * maxDistance;
            dy = dy / distance * maxDistance;
        }

        const normalizedX = dx / maxDistance;
        const normalizedY = dy / maxDistance;

        const deadZone = 0.12;

        touchMove.x = Math.abs(normalizedX) < deadZone
            ? 0
            : normalizedX;

        touchMove.y = Math.abs(normalizedY) < deadZone
            ? 0
            : normalizedY;

        // 조이스틱 손잡이가 중심에서 벗어나지 않도록 수정
        joystickKnob.style.transform =
            `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }

    joystickBase.addEventListener("pointerdown", event => {

        if (activePointer !== null) return;

        event.preventDefault();

        activePointer = event.pointerId;

        joystickBase.setPointerCapture(event.pointerId);

        moveJoystick(event);
    });

    joystickBase.addEventListener("pointermove", moveJoystick);

    joystickBase.addEventListener("pointerup", event => {

        if (activePointer !== event.pointerId) return;

        resetJoystick();
    });

    joystickBase.addEventListener("pointercancel", resetJoystick);
    joystickBase.addEventListener("lostpointercapture", resetJoystick);
}


/* =========================================
   서버 연결
========================================= */

const socket = io();

const connectionDot = document.getElementById("connectionDot");
const connectionText = document.getElementById("connectionText");
const peopleCount = document.getElementById("peopleCount");
const messages = document.getElementById("messages");
const nameInput = document.getElementById("playerName");
const chatInput = document.getElementById("chatInput");

let selfId = null;

let world = {
    width: 1800,
    height: 1200
};

let gameScene = null;

const sprites = new Map();
const playerData = new Map();

let lastSent = 0;


/* =========================================
   채팅
========================================= */

function addMessage(name, text, system = false) {

    const div = document.createElement("div");

    div.className = system ? "system-message" : "message";

    if (system) {

        div.textContent = text;

    } else {

        const strong = document.createElement("strong");
        strong.textContent = name;

        const span = document.createElement("span");
        span.textContent = text;

        div.append(strong, span);
    }

    messages.appendChild(div);

    while (messages.children.length > 80) {
        messages.removeChild(messages.firstChild);
    }

    messages.scrollTop = messages.scrollHeight;
}


/* =========================================
   접속자 관리
========================================= */

function updatePeopleCount() {
    peopleCount.textContent = `접속자 ${playerData.size}명`;
}

function createPlayer(p) {

    playerData.set(p.id, p);

    if (gameScene) {
        gameScene.addPlayer(p);
    }

    updatePeopleCount();
}

function removePlayer(id) {

    playerData.delete(id);

    if (gameScene) {
        gameScene.removePlayer(id);
    }

    updatePeopleCount();
}


/* =========================================
   소켓 이벤트
========================================= */

socket.on("connect", () => {

    connectionDot.classList.add("connected");
    connectionText.textContent = "서버 연결됨";
});

socket.on("disconnect", () => {

    connectionDot.classList.remove("connected");
    connectionText.textContent = "연결 끊김 · 재연결 중";
});

socket.on("welcome", (data) => {

    selfId = data.selfId;

    world = data.world || world;

    (data.players || []).forEach(createPlayer);

    addMessage("시스템", "월드에 접속했습니다.", true);
});

socket.on("playerJoined", (p) => {

    createPlayer(p);

    if (p.id !== selfId) {

        addMessage(
            "시스템",
            `${p.name}님이 접속했습니다.`,
            true
        );
    }
});

socket.on("playerUpdated", (p) => {

    playerData.set(p.id, p);

    if (gameScene) {
        gameScene.updatePlayer(p);
    }
});

socket.on("playerMoved", (p) => {

    const old = playerData.get(p.id);

    if (!old) return;

    old.x = p.x;
    old.y = p.y;

    playerData.set(p.id, old);

    if (gameScene) {
        gameScene.movePlayer(p.id, p.x, p.y);
    }
});

socket.on("playerLeft", (id) => {

    const p = playerData.get(id);

    removePlayer(id);

    if (p && id !== selfId) {

        addMessage(
            "시스템",
            `${p.name}님이 나갔습니다.`,
            true
        );
    }
});

socket.on("chat", (m) => {

    addMessage(m.name, m.text);
});


/* =========================================
   닉네임 변경
========================================= */

document.getElementById("saveName").addEventListener("click", () => {

    const name = nameInput.value.trim();

    if (!name) return;

    socket.emit("setName", name);

    nameInput.blur();
});

nameInput.addEventListener("keydown", e => {

    if (e.key === "Enter") {
        document.getElementById("saveName").click();
    }
});


/* =========================================
   채팅 전송
========================================= */

document.getElementById("chatForm").addEventListener("submit", (e) => {

    e.preventDefault();

    const text = chatInput.value.trim();

    if (!text) return;

    socket.emit("chat", text);

    chatInput.value = "";
    chatInput.focus();
});


/* =========================================
   게임 씬
========================================= */

class WorldScene extends Phaser.Scene {

    constructor() {
        super("World");
    }

    create() {

        gameScene = this;

        this.sprites = new Map();

        this.cameras.main.setBounds(
            0,
            0,
            world.width,
            world.height
        );

        this.physics.world.setBounds(
            0,
            0,
            world.width,
            world.height
        );

        this.drawWorld();

        // 키보드 입력
        this.keys = this.input.keyboard.addKeys(
            "W,A,S,D,UP,DOWN,LEFT,RIGHT",
            false
        );

        this.cursors = this.input.keyboard.createCursorKeys();

        // 기존 접속자 표시
        playerData.forEach(p => this.addPlayer(p));

        // 화면 비율에 맞춰 카메라 배율 조정
        this.adjustCamera();

        this.scale.on("resize", () => {
            this.adjustCamera();
        });
    }


    /* =====================================
       카메라 크기 조정
    ===================================== */

    adjustCamera() {

        const width = this.scale.width;
        const height = this.scale.height;

        if (!width || !height) return;

        /*
          가로보다 세로 화면에서
          세로 방향의 월드가 더 많이 보이도록 설정.
        */

        const zoomByWidth = width / 850;
        const zoomByHeight = height / 550;

        const zoom = Math.min(
            1,
            zoomByWidth,
            zoomByHeight
        );

        this.cameras.main.setZoom(zoom);
    }


    /* =====================================
       월드 생성
    ===================================== */

   
drawWorld() {

    const g = this.add.graphics();

    // 다각형 그리기
    const polygon = (points, color, alpha = 1) => {
        g.fillStyle(color, alpha);
        g.fillPoints(
            points.map(p => new Phaser.Geom.Point(p[0], p[1])),
            true
        );
    };

    // =====================================
    // 1. 눈 덮인 바닥
    // =====================================

    g.fillStyle(0xeaf2f7, 1);
    g.fillRect(0, 0, world.width, world.height);

    // 눈밭의 은은한 색상 변화
    for (let i = 0; i < 180; i++) {
        const x = (i * 173 + 41) % world.width;
        const y = (i * 107 + 29) % world.height;

        g.fillStyle(
            i % 3 === 0 ? 0xdce9f0 : 0xf5f8fb,
            0.7
        );

        g.fillCircle(x, y, 12 + (i % 8));
    }

    // =====================================
    // 2. 마을 중앙으로 이어지는 돌길
    // =====================================

    g.lineStyle(112, 0xc4cbd0, 1);
    g.beginPath();
    g.moveTo(0, 620);
    g.lineTo(420, 610);
    g.lineTo(650, 550);
    g.lineTo(900, 570);
    g.lineTo(1150, 550);
    g.lineTo(1400, 620);
    g.lineTo(1800, 620);
    g.strokePath();

    // 세로 방향 길
    g.lineStyle(100, 0xc4cbd0, 1);
    g.beginPath();
    g.moveTo(900, 0);
    g.lineTo(900, 350);
    g.lineTo(900, 570);
    g.lineTo(900, 850);
    g.lineTo(900, 1200);
    g.strokePath();

    // 길의 눈
    g.lineStyle(4, 0xe7edf1, 0.8);
    g.beginPath();
    g.moveTo(0, 620);
    g.lineTo(900, 570);
    g.lineTo(1800, 620);
    g.strokePath();

    // =====================================
    // 3. 입체적인 빨간 벽돌집
    // =====================================

    const drawHouse = (x, y, scale = 1) => {

        const w = 112 * scale;
        const h = 94 * scale;
        const d = 27 * scale;

        // 건물 그림자
        g.fillStyle(0x8795a1, 0.25);
        g.fillEllipse(
            x + w / 2,
            y + h + d,
            w * 1.4,
            24 * scale
        );

        // 오른쪽 측면
        polygon([
            [x + w, y + 30 * scale],
            [x + w + d, y + 17 * scale],
            [x + w + d, y + h],
            [x + w, y + h + 10 * scale]
        ], 0x762b2b);

        // 정면 벽돌 벽
        g.fillStyle(0x9f3834, 1);
        g.fillRect(x, y + 30 * scale, w, h);

        // 벽돌 무늬
        g.lineStyle(1.5 * scale, 0x692c2b, 0.8);

        for (let row = 0; row < 6; row++) {

            const yy = y + (43 + row * 14) * scale;

            g.lineBetween(
                x,
                yy,
                x + w,
                yy
            );

            const offset = row % 2 === 0 ? 0 : 15 * scale;

            for (
                let bx = x + offset;
                bx < x + w;
                bx += 30 * scale
            ) {
                g.lineBetween(
                    bx,
                    yy - 14 * scale,
                    bx,
                    yy
                );
            }
        }

        // 지붕 측면
        polygon([
            [x, y + 30 * scale],
            [x + w / 2, y - 13 * scale],
            [x + w + d, y + 17 * scale],
            [x + w, y + 30 * scale]
        ], 0x49383b);

        // 지붕 정면
        polygon([
            [x - 12 * scale, y + 31 * scale],
            [x + w / 2, y - 19 * scale],
            [x + w + 12 * scale, y + 31 * scale]
        ], 0x87352e);

        // 지붕 위 눈
        polygon([
            [x - 12 * scale, y + 31 * scale],
            [x + w / 2, y - 19 * scale],
            [x + w + 12 * scale, y + 31 * scale],
            [x + w + 3 * scale, y + 35 * scale],
            [x + w / 2, y - 10 * scale],
            [x - 5 * scale, y + 35 * scale]
        ], 0xf7fbff);

        // 창문
        const drawWindow = (wx, wy) => {

            g.fillStyle(0x4c3030, 1);
            g.fillRect(
                wx - 10 * scale,
                wy - 12 * scale,
                24 * scale,
                29 * scale
            );

            g.fillStyle(0xffd77b, 1);
            g.fillRect(
                wx - 7 * scale,
                wy - 9 * scale,
                18 * scale,
                23 * scale
            );

            g.lineStyle(2 * scale, 0x75412c, 1);

            g.lineBetween(
                wx + 2 * scale,
                wy - 9 * scale,
                wx + 2 * scale,
                wy + 14 * scale
            );

            g.lineBetween(
                wx - 7 * scale,
                wy + 2 * scale,
                wx + 11 * scale,
                wy + 2 * scale
            );
        };

        drawWindow(x + 30 * scale, y + 57 * scale);
        drawWindow(x + 82 * scale, y + 57 * scale);

        // 현관문
        g.fillStyle(0x57352b, 1);
        g.fillRoundedRect(
            x + 44 * scale,
            y + 84 * scale,
            25 * scale,
            40 * scale,
            4 * scale
        );

        g.fillStyle(0xf2c86c, 1);
        g.fillCircle(
            x + 63 * scale,
            y + 104 * scale,
            2.5 * scale
        );

        // 문 위 크리스마스 리스
        g.lineStyle(4 * scale, 0x247c49, 1);
        g.strokeCircle(
            x + 56 * scale,
            y + 72 * scale,
            10 * scale
        );

        g.fillStyle(0xd83d40, 1);
        g.fillCircle(
            x + 56 * scale,
            y + 82 * scale,
            3 * scale
        );

        // 지붕 장식
        g.lineStyle(3 * scale, 0xf5cf65, 1);
        g.lineBetween(
            x + 12 * scale,
            y + 22 * scale,
            x + w - 12 * scale,
            y + 22 * scale
        );
    };

    // 집 배치
    const houses = [
        [100, 120, 1.2],
        [340, 100, 1.05],
        [600, 115, 1.15],
        [1120, 110, 1.15],
        [1400, 130, 1.2],
        [1620, 310, 0.9],

        [80, 430, 1.15],
        [300, 850, 1.2],
        [550, 1010, 1.1],
        [1160, 980, 1.2],
        [1430, 850, 1.15],
        [1630, 650, 1.1],

        [120, 760, 0.9],
        [470, 300, 0.9],
        [1300, 320, 0.95],
        [1530, 1050, 0.9]
    ];

    houses.forEach(h => drawHouse(...h));

    // =====================================
    // 4. 눈 덮인 소나무
    // =====================================

    const drawPine = (x, y, size = 1) => {

        // 그림자
        g.fillStyle(0x8c9da9, 0.2);
        g.fillEllipse(x, y + 12 * size, 55 * size, 20 * size);

        // 나무 기둥
        g.fillStyle(0x79533b, 1);
        g.fillRect(
            x - 5 * size,
            y - 3 * size,
            10 * size,
            27 * size
        );

        // 나뭇잎
        for (let i = 0; i < 3; i++) {

            const yy = y - (22 + i * 24) * size;
            const width = (43 - i * 7) * size;

            polygon([
                [x, yy - 42 * size],
                [x - width, yy + 12 * size],
                [x + width, yy + 12 * size]
            ], 0x176044);

            // 눈 쌓인 부분
            polygon([
                [x, yy - 42 * size],
                [x - width * 0.72, yy + 2 * size],
                [x - width * 0.2, yy - 5 * size],
                [x, yy + 4 * size],
                [x + width * 0.35, yy - 4 * size]
            ], 0xf5fbff);
        }

        // 장식 전구
        g.fillStyle(0xffd66e, 1);
        g.fillCircle(x - 9 * size, y - 48 * size, 3 * size);
        g.fillCircle(x + 11 * size, y - 25 * size, 3 * size);
    };

    for (let i = 0; i < 45; i++) {

        const x = 35 + (i * 197 + 83) % 1730;
        const y = 45 + (i * 139 + 67) % 1100;

        if (
            Math.abs(x - 900) < 250 &&
            Math.abs(y - 570) < 190
        ) continue;

        drawPine(
            x,
            y,
            0.7 + (i % 5) * 0.12
        );
    }

    // =====================================
    // 5. 중앙 광장
    // =====================================

    g.fillStyle(0xe1e9ed, 1);
    g.fillCircle(900, 570, 170);

    g.lineStyle(8, 0xc0cbd1, 1);
    g.strokeCircle(900, 570, 170);

    g.fillStyle(0xf5f8fa, 1);
    g.fillCircle(900, 570, 150);

    // =====================================
    // 6. 대형 크리스마스 트리
    // =====================================

    // 트리 그림자
    g.fillStyle(0x758995, 0.3);
    g.fillEllipse(900, 630, 230, 65);

    // 트리 기둥
    g.fillStyle(0x70452e, 1);
    g.fillRect(884, 530, 32, 110);

    // 나무 층
    const treeLayers = [
        [900, 285, 85],
        [900, 350, 115],
        [900, 425, 145],
        [900, 510, 175]
    ];

    treeLayers.forEach((layer, i) => {

        const [x, y, width] = layer;

        polygon([
            [x, y - 85],
            [x - width, y + 55],
            [x + width, y + 55]
        ], i % 2 === 0 ? 0x087347 : 0x075c39);

        // 눈 장식
        polygon([
            [x, y - 85],
            [x - width * 0.65, y + 28],
            [x - width * 0.2, y + 14],
            [x, y + 35],
            [x + width * 0.25, y + 17]
        ], 0xeaf6f4);
    });

    // 트리 별
    g.fillStyle(0xffd44f, 1);
    g.fillPoints([
        new Phaser.Geom.Point(900, 155),
        new Phaser.Geom.Point(911, 183),
        new Phaser.Geom.Point(941, 183),
        new Phaser.Geom.Point(917, 201),
        new Phaser.Geom.Point(926, 230),
        new Phaser.Geom.Point(900, 213),
        new Phaser.Geom.Point(874, 230),
        new Phaser.Geom.Point(883, 201),
        new Phaser.Geom.Point(859, 183),
        new Phaser.Geom.Point(889, 183)
    ], true);

    // 전구 장식
    const ornaments = [
        [860, 300], [925, 315], [890, 350],
        [960, 375], [840, 405], [915, 420],
        [970, 460], [875, 480], [930, 510],
        [820, 520], [980, 540]
    ];

    ornaments.forEach((p, i) => {

        const colors = [
            0xffd84d,
            0xff4141,
            0x5bb9ff,
            0xfff0e1
        ];

        g.fillStyle(colors[i % colors.length], 1);
        g.fillCircle(p[0], p[1], 7);
    });

    // 선물 상자
    const drawGift = (x, y, color) => {

        g.fillStyle(color, 1);
        g.fillRect(x, y, 30, 25);

        g.fillStyle(0xffe5a1, 1);
        g.fillRect(x + 12, y, 6, 25);
        g.fillRect(x, y + 10, 30, 5);

        g.lineStyle(3, 0xffe5a1, 1);
        g.strokeCircle(x + 11, y - 2, 5);
        g.strokeCircle(x + 19, y - 2, 5);
    };

    drawGift(815, 605, 0xc93636);
    drawGift(855, 615, 0x347bc5);
    drawGift(925, 610, 0x36a56a);
    drawGift(965, 600, 0xd64e82);
    drawGift(880, 645, 0xe7ad36);

    // =====================================
    // 7. 눈사람
    // =====================================

    const drawSnowman = (x, y) => {

        g.fillStyle(0xffffff, 1);
        g.fillCircle(x, y, 22);
        g.fillCircle(x, y - 27, 15);

        g.fillStyle(0x282f39, 1);
        g.fillRect(x - 17, y - 50, 34, 5);
        g.fillRect(x - 11, y - 68, 22, 19);

        g.fillStyle(0x27333b, 1);
        g.fillCircle(x - 5, y - 29, 2);
        g.fillCircle(x + 5, y - 29, 2);

        g.fillStyle(0xe77b30, 1);
        g.fillTriangle(
            x, y - 25,
            x + 13, y - 21,
            x, y - 19
        );

        g.lineStyle(4, 0xc63838, 1);
        g.lineBetween(x - 12, y - 9, x + 12, y - 9);
    };

    drawSnowman(700, 690);
    drawSnowman(1100, 690);
    drawSnowman(350, 700);
    drawSnowman(1450, 700);

    // =====================================
    // 8. 가로등
    // =====================================

    const drawLamp = (x, y) => {

        g.fillStyle(0x414b56, 1);
        g.fillRect(x - 4, y - 30, 8, 65);

        g.fillStyle(0xffdc84, 1);
        g.fillCircle(x, y - 35, 11);

        g.lineStyle(2, 0x59626b, 1);
        g.strokeCircle(x, y - 35, 11);

        g.fillStyle(0xffe6a4, 0.12);
        g.fillCircle(x, y - 35, 28);
    };

    drawLamp(620, 560);
    drawLamp(1180, 560);
    drawLamp(900, 790);
    drawLamp(500, 800);
    drawLamp(1300, 800);

    // =====================================
    // 9. 눈 내리는 효과용 눈송이
    // =====================================

    this.snowflakes = [];

    for (let i = 0; i < 100; i++) {

        const x = (i * 157 + 31) % world.width;
        const y = (i * 113 + 17) % world.height;

        const flake = this.add.circle(
            x,
            y,
            1 + (i % 3),
            0xffffff,
            0.75
        );

        flake.setDepth(2000);

        this.snowflakes.push({
            sprite: flake,
            speed: 15 + (i % 25),
            drift: (i % 5 - 2) * 4
        });
    }

    // =====================================
    // 10. 월드 테두리
    // =====================================

    g.lineStyle(16, 0xb6cbd5, 1);
    g.strokeRect(0, 0, world.width, world.height);

    // 월드 이름
    this.add.text(
        900,
        65,
        "CHRISTMAS VILLAGE",
        {
            fontFamily: "sans-serif",
            fontSize: "32px",
            color: "#ffffff",
            stroke: "#315b52",
            strokeThickness: 7,
            fontStyle: "bold"
        }
    ).setOrigin(0.5).setDepth(2000);
}



    /* =====================================
       플레이어 생성
    ===================================== */

    addPlayer(p) {

        if (this.sprites.has(p.id)) {
            return;
        }

        const color = p.id === selfId
            ? 0x5e79ff
            : (p.color || 0xffbb66);

        const container = this.add.container(p.x, p.y);

        const shadow = this.add.ellipse(
            0,
            15,
            32,
            12,
            0x25462d,
            0.35
        );

        const body = this.add.circle(
            0,
            0,
            15,
            color
        ).setStrokeStyle(3, 0xffffff, 0.95);

        const face = this.add.circle(
            0,
            -3,
            5,
            0xffe4c5
        );

        const label = this.add.text(
            0,
            -34,
            p.name || "탐험가",
            {
                fontFamily: "sans-serif",
                fontSize: "13px",
                color: "#ffffff",
                stroke: "#25452f",
                strokeThickness: 4,
                fontStyle: "bold"
            }
        ).setOrigin(0.5);

        container.add([
            shadow,
            body,
            face,
            label
        ]);

        container.setDepth(p.y);

        this.sprites.set(p.id, {
            container,
            label
        });

        if (p.id === selfId) {

            this.cameras.main.startFollow(
                container,
                true,
                0.12,
                0.12
            );
        }
    }


    /* =====================================
       플레이어 이름 갱신
    ===================================== */

    updatePlayer(p) {

        const s = this.sprites.get(p.id);

        if (s) {
            s.label.setText(p.name || "탐험가");
        }
    }


    /* =====================================
       플레이어 이동
    ===================================== */

    movePlayer(id, x, y) {

        const s = this.sprites.get(id);

        if (s) {

            s.container.setPosition(x, y);
            s.container.setDepth(y);
        }
    }


    /* =====================================
       플레이어 제거
    ===================================== */

    removePlayer(id) {

        const s = this.sprites.get(id);

        if (s) {

            s.container.destroy();
            this.sprites.delete(id);
        }
    }


    /* =====================================
       이동 처리
    ===================================== */

    update(time) {

        if (!selfId) return;

        const me = playerData.get(selfId);

        if (!me) return;

        let dx = 0;
        let dy = 0;

        // 입력창에 커서가 있으면 키보드 이동 중단
        const active = document.activeElement;

        const isTyping =
            active &&
            (
                active.tagName === "INPUT" ||
                active.tagName === "TEXTAREA" ||
                active.isContentEditable
            );

        // PC 키보드 조작
        if (!isTyping) {

            if (
                this.keys.A.isDown ||
                this.cursors.left.isDown
            ) {
                dx -= 1;
            }

            if (
                this.keys.D.isDown ||
                this.cursors.right.isDown
            ) {
                dx += 1;
            }

            if (
                this.keys.W.isDown ||
                this.cursors.up.isDown
            ) {
                dy -= 1;
            }

            if (
                this.keys.S.isDown ||
                this.cursors.down.isDown
            ) {
                dy += 1;
            }
        }

        // 모바일 조이스틱
        dx += touchMove.x;
        dy += touchMove.y;

        // 이동
        if (dx || dy) {

            const len = Math.hypot(dx, dy) || 1;

            const delta = this.game.loop.delta / 1000;

            me.x = Phaser.Math.Clamp(
                me.x + (dx / len) * 220 * delta,
                24,
                world.width - 24
            );

            me.y = Phaser.Math.Clamp(
                me.y + (dy / len) * 220 * delta,
                24,
                world.height - 24
            );

            this.movePlayer(
                selfId,
                me.x,
                me.y
            );

            // 서버에 위치 전송
            if (time - lastSent > 45) {

                socket.emit("move", {
                    x: me.x,
                    y: me.y
                });

                lastSent = time;
            }
        }
    }
}


/* =========================================
   Phaser 게임 실행
========================================= */

new Phaser.Game({

    type: Phaser.AUTO,

    parent: "game",

    width: 1100,
    height: 620,

    backgroundColor: "#83c879",

    physics: {
        default: "arcade",

        arcade: {
            debug: false
        }
    },

    scale: {
        /*
          FIT 대신 RESIZE 사용.
          실제 맵 영역 크기에 맞춰 게임 화면을 조절.
        */
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH
    },

    scene: [WorldScene]
});
