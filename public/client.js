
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
// =====================================
// 소원나무 브라우저 ID
// =====================================

let browserId = localStorage.getItem("myWorldBrowserId");

if (!browserId) {
    browserId = crypto.randomUUID();
    localStorage.setItem("myWorldBrowserId", browserId);
}

let wishes = [];

const connectionDot = document.getElementById("connectionDot");
const connectionText = document.getElementById("connectionText");
const peopleCount = document.getElementById("peopleCount");
const messages = document.getElementById("messages");
const nameInput = document.getElementById("playerName");
const chatInput = document.getElementById("chatInput");

let selfId = null;

let world = {
    width: 3200,
    height: 2400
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

    socket.emit("getWishes");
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
// =====================================
// 소원나무 창
// =====================================

const wishModal = document.getElementById("wishModal");
const wishInput = document.getElementById("wishInput");
const wishMessage = document.getElementById("wishMessage");

function openWishWrite() {
    wishModal.classList.add("show");

    document.getElementById("wishTitle").textContent = "🎄 소원나무";
    document.getElementById("wishWriteArea").style.display = "block";
    document.getElementById("wishViewArea").style.display = "none";

    wishMessage.textContent = "";
}

function openWishView(wish) {
    wishModal.classList.add("show");

    document.getElementById("wishTitle").textContent = "걸려 있는 소원";
    document.getElementById("wishWriteArea").style.display = "none";
    document.getElementById("wishViewArea").style.display = "block";

    document.getElementById("wishAuthor").textContent =
        `${wish.name}님의 소원`;

    document.getElementById("wishContent").textContent = wish.text;

    wishMessage.textContent = "";
}

document.getElementById("wishCloseButton").addEventListener("click", () => {
    wishModal.classList.remove("show");
});

wishModal.addEventListener("click", (event) => {
    if (event.target === wishModal) {
        wishModal.classList.remove("show");
    }
});

// 글자 수 표시
wishInput.addEventListener("input", () => {
    document.getElementById("wishCharCount").textContent =
        `${wishInput.value.length} / 100`;
});

// 소원 제출
document.getElementById("wishSubmitButton").addEventListener("click", () => {
    const text = wishInput.value.trim();

    if (!text) {
        wishMessage.textContent = "소원 내용을 입력해 주세요.";
        return;
    }

    socket.emit("addWish", {
        browserId,
        text
    });
});

// 서버 응답
socket.on("wishResult", (result) => {
    wishMessage.textContent = result.message;

    if (result.success) {
        wishInput.value = "";
        document.getElementById("wishCharCount").textContent = "0 / 100";

        setTimeout(() => {
            wishModal.classList.remove("show");
        }, 1000);
    }
});

// 저장된 소원 목록 수신
socket.on("wishList", (list) => {
    wishes = Array.isArray(list) ? list : [];

    if (gameScene) {
        gameScene.renderWishNotes();
    }
});

// 새 소원 실시간 수신
socket.on("wishAdded", (wish) => {
    wishes.push(wish);

    if (gameScene) {
        gameScene.renderWishNotes();
    }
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

preload() {
    this.load.image("snow-tile", "assets/tiles/snow.png");
    this.load.image("road-horizontal", "assets/tiles/road-horizontal.png");
    this.load.image("road-vertical", "assets/tiles/road-vertical.png");
    this.load.image("road-corner", "assets/tiles/road-corner.png");
    this.load.image("road-t-junction", "assets/tiles/road-t-junction.png");
    this.load.image("plaza-tile", "assets/tiles/plaza.png");
    this.load.image("snow-footprints", "assets/tiles/snow-footprints.png");
   // 크리스마스 트리
   this.load.image(
       "christmas-tree",
       "assets/objects/christmas-tree.png"
   );
   // 소원 우체통
   this.load.image(
       "wish-mailbox",
       "assets/objects/wish-mailbox.png"
);

// 크리스마스 발판
this.load.image(
    "christmas-platform",
    "assets/objects/christmas-platform.png"
);
   // =====================================
   // 크리스마스 마을 건물 이미지
   // =====================================

   this.load.image(
       "train-station",
       "assets/buildings/train-station.png"
   );
   
   this.load.image(
       "cottage-shop",
       "assets/buildings/cottage-shop.png"
   );

   this.load.image(
       "bakery",
       "assets/buildings/bakery.png"
   );

   this.load.image(
       "brick-house",
       "assets/buildings/brick-house.png"
   );

   this.load.image(
       "town-hall-clock",
       "assets/buildings/town-hall-clock.png"
   );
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
       // =====================================
      // 공통 상호작용 시스템
      // =====================================

      this.interactables = [];

      this.interactionHint = this.add.text(
          0,
          0,
          "E  상호작용",
          {
              fontSize: "15px",
              fontStyle: "bold",
              color: "#ffffff",
              backgroundColor: "#276342",
              padding: { x: 10, y: 7 }
          }
      );

      this.interactionHint
          .setOrigin(0.5, 1)
          .setDepth(100000)
          .setVisible(false);
       
        this.drawWorld();
        this.renderWishNotes();
       
    // =====================================
    // CHRISTMAS SNOW EFFECT
    // =====================================

    // 눈송이 텍스처 생성
    const snowGraphics = this.make.graphics({
        x: 0,
        y: 0,
        add: false
    });

    snowGraphics.fillStyle(0xffffff, 1);
    snowGraphics.fillCircle(8, 8,5);
    snowGraphics.generateTexture("snow-particle", 16, 16);
    snowGraphics.destroy();

    // 눈 내리는 파티클
    this.snowEmitter = this.add.particles(
        0,
        0,
        "snow-particle",
        {
            x: {
                min: 0,
                max: world.width
            },
            y: -20,
            lifespan: 12000,
            speedY: {
                min: 65,
                max: 130
            },
            speedX: {
                min: -15,
                max: 15
            },
            scale: {
                min: 0.7,
                max: 1.2
            },
            alpha: {
                min: 5.5,
                max: 1
            },
            frequency: 65,
            quantity: 1
        }
    );

    // 눈을 물체 앞쪽에 표시
    this.snowEmitter.setDepth(9000);


        // 키보드 입력
        this.keys = this.input.keyboard.addKeys(
            "W,A,S,D,UP,DOWN,LEFT,RIGHT,E",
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

    // 눈밭
    this.add.tileSprite(
        world.width / 2,
        world.height / 2,
        world.width,
        world.height,
        "snow-tile"
    ).setDepth(-100);

    // 눈 발자국
    const patches = [
        [250, 250], [1450, 250],
        [300, 1000], [1500, 1000],
        [650, 400], [1200, 900]
    ];

    patches.forEach(([x, y]) => {
        this.add.image(x, y, "snow-footprints")
            .setDisplaySize(256, 256)
            .setAlpha(0.42)
            .setDepth(-95);
    });

    // 가로 돌길
    [36, 468, 1332, 1764].forEach(x => {
        this.add.image(x, 760, "road-horizontal")
            .setDisplaySize(432, 432)
            .setDepth(-90);
    });

    // 세로 돌길
    [-104, 328, 1192].forEach(y => {
        this.add.image(900, y, "road-vertical")
            .setDisplaySize(432, 432)
            .setDepth(-90);
    });

    // 중앙 광장
    this.add.image(1600, 1200, "plaza-tile")
        .setDisplaySize(432, 432)
        .setDepth(-89);
   

/* =====================================
   CHRISTMAS CENTRAL PLAZA
===================================== */

// 1. 원형 발판
this.add.image(1600, 1200, "christmas-platform")
    .setDisplaySize(850, 315)
    .setDepth(-89);

// 2. 크리스마스 트리
const treeY = 750;

this.add.image(1600, treeY, "christmas-tree")
    .setOrigin(0.5, 1)
    .setDisplaySize(576, 696)
    .setDepth(treeY);

// 소원 우체통
this.wishMailbox = this.add.image(1600, 1325, "wish-mailbox")
    .setOrigin(0.5, 1)
    .setDisplaySize(140, 140)
    .setDepth(8500);
// 우체통 상호작용 등록
this.interactables.push({
    x: 1600,
    y: 1335,
    radius: 55,
    label: "소원 빌기",
    action: () => openWishWrite()
});
   

    // 맵 테두리
    const border = this.add.graphics();
    border.lineStyle(10, 0xc5d7e5, 0.9);
    border.strokeRect(0, 0, world.width, world.height);
    border.setDepth(-80);
   // =====================================
// 크리스마스 마을 건물 배치
// =====================================

// 건물 충돌 영역 초기화
this.buildingCollisions = [];

// 건물 생성 함수
const addBuilding = (
    x,
    y,
    image,
    width,
    height,
    collisionWidth,
    collisionHeight
) => {

    const building = this.add.image(x, y, image)
        .setOrigin(0.5, 1)
        .setDisplaySize(width, height)
        .setDepth(y);

    // 건물 앞쪽 벽 충돌 영역
    this.buildingCollisions.push({
        left: x - collisionWidth / 2,
        right: x + collisionWidth / 2,
        top: y - collisionHeight,
        bottom: y
    });

    return building;
};


// =====================================
// 북쪽 중앙 - 기차역
// =====================================

addBuilding(
    1600, 530,
    "train-station",
    700, 467,
    620, 105
);


// =====================================
// 서쪽 주거 구역
// =====================================

addBuilding(
    500, 850,
    "cottage-shop",
    350, 320,
    300, 100
);

addBuilding(
    1050, 850,
    "brick-house",
    350, 320,
    300, 100
);

addBuilding(
    500, 1750,
    "brick-house",
    350, 320,
    300, 100
);


// =====================================
// 동쪽 상점 구역
// =====================================

addBuilding(
    2700, 850,
    "bakery",
    380, 315,
    330, 100
);

addBuilding(
    2150, 850,
    "brick-house",
    350, 320,
    300, 100
);

addBuilding(
    2700, 1750,
    "cottage-shop",
    350, 320,
    300, 100
);


// =====================================
// 남쪽 중앙 - 시청 시계탑
// =====================================

addBuilding(
    1600, 2350,
    "town-hall-clock",
    700, 467,
    620, 115
);
}

   // =====================================
// 소원 쪽지 생성
// =====================================

renderWishNotes() {

    if (this.wishNotes) {
        this.wishNotes.forEach(note => note.destroy());
    }

    this.wishNotes = [];

    // 최근 소원 12개 표시
    const positions = [
        [1455, 790], [1530, 730], [1625, 750], [1720, 810],
        [1420, 900], [1500, 865], [1690, 880], [1770, 930],
        [1460, 1000], [1560, 960], [1660, 990], [1740, 1030]
    ];

    const visibleWishes = wishes.slice(-12);

    visibleWishes.forEach((wish, index) => {

        const [x, y] = positions[index];

        const paper = this.add.rectangle(
            x,
            y,
            58,
            42,
            0xffedbd
        );

        paper.setStrokeStyle(2, 0xb58b4b);
        paper.setDepth(8500);
        paper.setRotation((index % 2 === 0 ? -1 : 1) * 0.08);
        paper.setInteractive({ useHandCursor: true });

        const text = this.add.text(
            x,
            y,
            "소원",
            {
                fontSize: "13px",
                color: "#68451f",
                fontStyle: "bold"
            }
        );

        text.setOrigin(0.5);
        text.setDepth(8501);
        text.setRotation(paper.rotation);

        paper.on("pointerdown", () => {
            openWishView(wish);
        });

        text.setInteractive({ useHandCursor: true });
        text.on("pointerdown", () => {
            openWishView(wish);
        });

        const noteGroup = this.add.container(0, 0, [paper, text]);
        noteGroup.setDepth(8500);

        this.wishNotes.push(noteGroup);
    });
}
   // =====================================
   // 공통 상호작용 오브젝트 등록
   // =====================================

   registerInteraction(data) {

       this.interactables.push({
           x: data.x,
           y: data.y,
           radius: data.radius || 90,
           label: data.label || "E 상호작용",
           action: data.action
       });

   }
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
            p.name || "주",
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
        ]);

        // 닉네임을 독립적으로 표시
        label.setPosition(p.x, p.y - 34);
        label.setDepth(99999);
       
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
            s.label.setText(p.name || "주민");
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
           // 닉네임도 캐릭터를 따라 이동
           s.label.setPosition(x, y - 34);
           s.label.setDepth(99999);
        }
    }


    /* =====================================
       플레이어 제거
    ===================================== */
   
    removePlayer(id) {

        const s = this.sprites.get(id);

        if (s) {
            s.label.destroy();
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
      // =====================================
      // 공통 E 키 상호작용 처리
      // =====================================

      let nearestInteraction = null;
      let nearestDistance = Infinity;

      if (!isTyping) {
          this.interactables.forEach(object => {
              const distance = Phaser.Math.Distance.Between(
                  me.x,
                  me.y,
                  object.x,
                  object.y
              );

              if (
                  distance <= object.radius &&
                  distance < nearestDistance
              ) {
                  nearestDistance = distance;
                  nearestInteraction = object;
              }
          });
      }
     // 모바일에서만 상호작용 버튼 표시
     const mobileButton = document.getElementById("mobileInteractButton");

     if (mobileButton) {
         mobileButton.classList.toggle(
             "is-visible",
             !!nearestInteraction
         );
     }

      // 현재 상호작용 대상 저장
      this.nearestInteraction = nearestInteraction;

      // 상호작용 안내 표시
      if (nearestInteraction) {
          this.interactionHint
              .setText(nearestInteraction.label)
              .setPosition(
                  nearestInteraction.x,
                  nearestInteraction.y - 85
              )
              .setVisible(true);
      } else {
          this.interactionHint.setVisible(false);
      }

      // E 키 실행
      if (
          !isTyping &&
          nearestInteraction &&
          Phaser.Input.Keyboard.JustDown(this.keys.E)
      ) {
          nearestInteraction.action();
      }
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

        // 이동 거리 계산
        const moveX = (dx / len) * 220 * delta;
        const moveY = (dy / len) * 220 * delta;

        // 장애물 충돌 검사
        const isBlocked = (x, y) => {

            // 1. 크리스마스트리 밑동
            const treeCollision =
                Math.pow((x - 1600) / 85, 2) +
                Math.pow((y - 1100) / 65, 2) < 1;

            // 2. 소원 우체통 실제 밑부분만 충돌 처리
            const mailboxCollision =
                x > 1582 &&
                x < 1618 &&
                y > 1290 &&
                y < 1320;
           // 3. 건물 충돌 검사
           const buildingCollision = (
               this.buildingCollisions || []
           ).some(rect =>
               x > rect.left - 18 &&
               x < rect.right + 18 &&
               y > rect.top - 18 &&
               y < rect.bottom + 18
           );

            return treeCollision ||
                   mailboxCollision ||
                   buildingCollision;
        };

        // 가로 이동 검사
        const nextX = Phaser.Math.Clamp(
            me.x + moveX,
            24,
            world.width - 24
        );

        if (!isBlocked(nextX, me.y)) {
            me.x = nextX;
        }

        // 세로 이동 검사
        const nextY = Phaser.Math.Clamp(
            me.y + moveY,
            24,
            world.height - 24
        );
        
        if (!isBlocked(me.x, nextY)) {
            me.y = nextY;
        }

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

    backgroundColor: "#eaf2fb",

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

// 모바일 상호작용 버튼
const mobileInteractButton =
    document.getElementById("mobileInteractButton");

if (mobileInteractButton) {
    mobileInteractButton.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();

        if (
            gameScene &&
            gameScene.nearestInteraction
        ) {
            gameScene.nearestInteraction.action();
        }
    });
}
