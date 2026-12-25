"use strict";

(() => {
  const container = document.getElementById(
    "paypal-container-MF7QQZCLSA94A"
  );

  if (!container) return;

  if (!window.paypal || !window.paypal.HostedButtons) {
    container.textContent = "PayPal не се зареди.";
    return;
  }

  window.paypal.HostedButtons({
    hostedButtonId: "MF7QQZCLSA94A"
  }).render("#paypal-container-MF7QQZCLSA94A")
    .catch(() => {
      container.textContent =
        "Плащането временно не е достъпно.";
    });
})();
