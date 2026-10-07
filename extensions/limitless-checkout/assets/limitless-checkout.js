(() => {
  const config = document.getElementById("limitless-checkout-config");
  if (!config || window.__limitlessCheckoutInstalled) return;
  window.__limitlessCheckoutInstalled = true;

  const endpoint = config.dataset.endpoint;
  if (!endpoint) return;

  let redirecting = false;

  const isCheckoutControl = (element) => {
    if (!(element instanceof Element)) return false;
    const control = element.closest([
      'button[name="checkout"]',
      'input[name="checkout"]',
      'a[href="/checkout"]',
      'a[href$="/checkout"]',
      '[data-testid="checkout-button"]',
      '[data-checkout-button]',
      'button[type="submit"][form*="cart"]'
    ].join(","));
    if (control) return true;
    const button = element.closest("button, a, input[type=submit]");
    const label = (button?.textContent || button?.getAttribute("value") || button?.getAttribute("aria-label") || "").trim().toLowerCase();
    return label === "checkout" || label === "check out";
  };

  const isCheckoutSubmit = (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return false;
    const submitter = event.submitter;
    if (submitter instanceof HTMLElement && submitter.getAttribute("name") === "checkout") return true;
    return form.action.includes("/cart") && Boolean(form.querySelector('[name="checkout"]'));
  };

  const handoff = async () => {
    if (redirecting) return;
    redirecting = true;

    try {
      const cartResponse = await fetch("/cart.js", {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!cartResponse.ok) throw new Error("Could not read the Shopify cart.");

      const cart = await cartResponse.json();
      const items = Array.isArray(cart.items)
        ? cart.items.map((item) => ({
            variantId: String(item.variant_id),
            quantity: Number(item.quantity),
          }))
        : [];

      if (!items.length) throw new Error("Your cart is empty.");

      const response = await fetch(endpoint, {
        method: "POST",
        mode: "cors",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ items }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.checkoutUrl) {
        throw new Error(result.error || "Limitless checkout is temporarily unavailable.");
      }

      window.location.assign(result.checkoutUrl);
    } catch (error) {
      redirecting = false;
      const message = error instanceof Error ? error.message : "Limitless checkout is temporarily unavailable.";
      window.alert(message + " Please try again.");
    }
  };

  const checkoutSelector = [
    'button[name="checkout"]',
    'input[name="checkout"]',
    'a[href="/checkout"]',
    'a[href$="/checkout"]',
    '[data-testid="checkout-button"]',
    '[data-checkout-button]',
    'button[type="submit"][form*="cart"]'
  ].join(",");

  const bindCheckoutControls = (root = document) => {
    const controls = root.querySelectorAll ? root.querySelectorAll(checkoutSelector) : [];
    controls.forEach((control) => {
      if (!(control instanceof HTMLElement) || control.dataset.limitlessBound === "true") return;
      control.dataset.limitlessBound = "true";
      if (control instanceof HTMLAnchorElement) control.removeAttribute("href");
      if (control instanceof HTMLButtonElement) control.type = "button";
      control.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        void handoff();
      }, true);
    });
  };

  bindCheckoutControls();
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof Element) {
          if (node.matches(checkoutSelector)) bindCheckoutControls(node.parentElement || document);
          else bindCheckoutControls(node);
        }
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener(
    "click",
    (event) => {
      if (!isCheckoutControl(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void handoff();
    },
    true,
  );

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!isCheckoutControl(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void handoff();
    },
    true,
  );

  document.addEventListener(
    "submit",
    (event) => {
      if (!isCheckoutSubmit(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void handoff();
    },
    true,
  );
})();
