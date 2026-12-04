document.querySelectorAll("[data-password-target]").forEach((button) => {
    const input = document.getElementById(button.dataset.passwordTarget);
    if (!input) return;

    button.addEventListener("click", () => {
        const reveal = input.type === "password";
        input.type = reveal ? "text" : "password";
        button.setAttribute("aria-pressed", String(reveal));
        button.textContent = reveal ? "Hide" : "Show";
    });
});
