"use strict";

(() => {
  const form = document.getElementById("createRoomForm");
  if (!form) return;

  const status = document.getElementById("createRoomStatus");
  const button = document.getElementById("createRoomBtn");
  const result = document.getElementById("createdRoomResult");

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const roomName =
      document.getElementById("roomName").value.trim();

    const password =
      document.getElementById("roomPassword").value;

    const confirm =
      document.getElementById("roomPasswordConfirm").value;

    result.hidden = true;

    if (!roomName || roomName.length > 50) {
      status.textContent = "Невалидно име на стаята.";
      return;
    }

    if (password.length < 12 || password.length > 128) {
      status.textContent =
        "Паролата трябва да е между 12 и 128 символа.";
      return;
    }

    if (password !== confirm) {
      status.textContent = "Паролите не съвпадат.";
      return;
    }

    button.disabled = true;
    status.textContent = "Създаване на защитена стая...";

    try {
      const response = await fetch("/api/admin/rooms/create", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          roomName,
          password
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.ok !== true) {
        throw new Error(
          response.status === 401 || response.status === 403
            ? "Необходим е администраторски достъп."
            : data.error || "Стаята не е създадена."
        );
      }

      document.getElementById("createdPersonalKey")
        .textContent = data.personalKey || "";

      document.getElementById("createdVerificationCode")
        .textContent = data.verificationCode || "";

      document.getElementById("createdPin")
        .textContent = data.pin || "";

      result.hidden = false;

      document.getElementById("roomPassword").value = "";
      document.getElementById("roomPasswordConfirm").value = "";

      status.textContent = "Стаята е създадена успешно.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
})();
