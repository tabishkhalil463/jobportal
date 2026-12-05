(() => {
    const duration = 5000;
    const noticeId = "browser-validation-feedback";
    let field;
    let validationTimer;
    let invalidBatch = false;

    function clearValidation() {
        window.clearTimeout(validationTimer);
        document.getElementById(noticeId)?.remove();
        if (field) {
            const ids = (field.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(id => id && id !== noticeId);
            if (ids.length) field.setAttribute("aria-describedby", ids.join(" "));
            else field.removeAttribute("aria-describedby");
        }
        field = undefined;
    }

    document.addEventListener("invalid", event => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement)) return;
        if (!input.validationMessage || !input.getClientRects().length) return;
        event.preventDefault();
        if (invalidBatch) return;
        invalidBatch = true;
        queueMicrotask(() => { invalidBatch = false; });
        clearValidation();
        field = input;
        const message = document.createElement("div");
        message.id = noticeId;
        message.className = "account-error browser-validation-feedback";
        message.setAttribute("role", "alert");
        document.body.append(message);
        message.textContent = input.validationMessage;
        const ids = input.getAttribute("aria-describedby");
        input.setAttribute("aria-describedby", ids ? `${ids} ${noticeId}` : noticeId);
        input.focus();
        validationTimer = window.setTimeout(clearValidation, duration);
    }, true);

    document.addEventListener("input", event => {
        const input = event.target;
        if (field === input || (input instanceof HTMLInputElement && input.type === "radio"
            && field instanceof HTMLInputElement && field.form === input.form && field.name === input.name)) {
            clearValidation();
        }
    });

    // Django templates also receive notices from server responses and older AJAX forms.
    if (!document.body.classList.contains("portal")) return;
    const selector = "[data-timed-feedback], .alert-success, .alert-danger, .errorlist, .invalid-feedback";
    const timers = new WeakMap();

    function start(notice) {
        window.clearTimeout(timers.get(notice));
        notice.removeAttribute("data-feedback-dismissed");
        if (!notice.textContent.trim()) return;
        timers.set(notice, window.setTimeout(() => {
            notice.setAttribute("data-feedback-dismissed", "");
        }, duration));
    }

    document.querySelectorAll(selector).forEach(start);
    new MutationObserver(records => {
        const notices = new Set();
        for (const record of records) {
            const target = record.target instanceof Element ? record.target : record.target.parentElement;
            const notice = target?.closest(selector);
            if (notice) notices.add(notice);
            for (const added of record.addedNodes) {
                if (!(added instanceof Element)) continue;
                if (added.matches(selector)) notices.add(added);
                added.querySelectorAll(selector).forEach(element => notices.add(element));
            }
        }
        notices.forEach(start);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
})();
