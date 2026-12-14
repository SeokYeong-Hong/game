/**
 * keyboard-controls.js
 * 역할: 브라우저 키보드 입력을 게임 입력 콜백으로 전달한다.
 * 사용처: main.js에서 입력 처리기를 등록한다.
 */
(function () {
  const MOVEMENT_KEYS = new Set([
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "Space",
    "ShiftLeft",
    "ShiftRight",
  ]);

  function installGameKeyboardControls(handlers) {
    window.addEventListener("keydown", (event) => {
      if (MOVEMENT_KEYS.has(event.code)) {
        handlers.onKeyDown(event.code);
      }

      if (event.repeat && event.code !== "Space") {
        return;
      }

      if (event.code === "Escape") {
        event.preventDefault();
        handlers.onEscape();
      } else if (event.code === "Space") {
        event.preventDefault();
        handlers.onJump();
      } else if (/^Digit[1-4]$/.test(event.code)) {
        handlers.onSelectSlot(Number(event.code.slice(-1)));
      } else if (event.code === "KeyF") {
        handlers.onAttack();
      } else if (event.code === "KeyI") {
        handlers.onToggleInventory();
      } else if (event.code === "KeyP") {
        handlers.onToggleShop();
      } else if (event.code === "KeyR") {
        handlers.onResetWorld();
      } else if (event.code === "Enter") {
        handlers.onRestart();
      }
    });

    window.addEventListener("keyup", (event) => {
      if (MOVEMENT_KEYS.has(event.code)) {
        handlers.onKeyUp(event.code);
      }
    });

    window.addEventListener("blur", handlers.onBlur);
  }

  window.installGameKeyboardControls = installGameKeyboardControls;
})();
