/**
 * Telegram Mini App: авто-вход по профилю Telegram, аватар, скрытие регистрации.
 */
(function () {
  const API_BASE = "https://cryptoxpulse.pro/api";
  const STORE_KEY = "user_store";

  function getTg() {
    return window.Telegram && window.Telegram.WebApp;
  }

  function isMiniApp() {
    const tg = getTg();
    return Boolean(tg && tg.initData);
  }

  function displayName(user) {
    const parts = [user.first_name, user.last_name].filter(Boolean);
    if (parts.length) return parts.join(" ");
    if (user.username) return "@" + user.username;
    return "User " + user.id;
  }

  function persistUserStore(result, tgUser) {
    if (!result) return;
    const name = displayName(tgUser);
    const enriched = {
      ...result,
      login: name,
      avatarUrl: tgUser.photo_url || result.avatarUrl,
      telegramId: tgUser.id,
      telegramUsername: tgUser.username || null,
    };
    const prev = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    const token = enriched.token || prev.token;
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        ...prev,
        user_info: enriched,
        token,
        graphic_type: prev.graphic_type || "line",
        selected_currency_chart: prev.selected_currency_chart || "BTC",
      })
    );
    window.__TG_PROFILE__ = {
      photoUrl: tgUser.photo_url,
      displayName: name,
    };
  }

  async function postJson(path, body) {
    const res = await fetch(API_BASE + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || res.statusText);
      err.response = { data };
      throw err;
    }
    return data;
  }

  async function authenticateTelegram(tg) {
    const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (!user || !user.id) {
      throw new Error("Нет данных пользователя Telegram");
    }

    const initData = tg.initData;
    const tgToken = "tg_" + user.id;
    const login = user.username || "tg" + user.id;
    const email = user.id + "@telegram.user";
    const password = "TgSec_" + user.id + "_Bv";

    let result = null;

    try {
      const data = await postJson("/auth/telegram", {
        initData,
        telegramId: user.id,
        username: user.username,
        firstName: user.first_name,
        lastName: user.last_name,
        photoUrl: user.photo_url,
      });
      result = data.result;
    } catch (_) {
      /* endpoint may be absent */
    }

    if (!result) {
      try {
        const data = await postJson("/auth/anon/login", { token: tgToken });
        result = data.result;
      } catch (_) {}
    }

    if (!result) {
      try {
        const data = await postJson("/auth/login", { login, password });
        result = data.result;
      } catch (_) {}
    }

    if (!result) {
      try {
        const data = await postJson("/auth/register", {
          login,
          email,
          password,
          password_repeat: password,
        });
        result = data.result;
      } catch (e) {
        if (e.response && e.response.data && e.response.data.message === "EXISTS") {
          const data = await postJson("/auth/login", { login, password });
          result = data.result;
        } else {
          throw e;
        }
      }
    }

    if (!result) {
      throw new Error("Не удалось войти через API");
    }

    persistUserStore(result, user);
    return result;
  }

  function applyTelegramTheme(tg) {
    tg.ready();
    tg.expand();
    document.documentElement.dataset.tgMiniapp = "true";
    if (tg.themeParams && tg.themeParams.bg_color) {
      document.documentElement.style.setProperty(
        "--tg-theme-bg-color",
        tg.themeParams.bg_color
      );
    }
    if (tg.colorScheme === "dark") {
      document.documentElement.classList.add("tg-dark");
    }
  }

  function applyAvatar() {
    const url = window.__TG_PROFILE__ && window.__TG_PROFILE__.photoUrl;
    if (!url) return;
    document.querySelectorAll(".avatar img, .mobile_avatar img").forEach((img) => {
      if (img.src !== url) {
        img.src = url;
        img.style.objectFit = "cover";
        img.style.borderRadius = "50%";
      }
    });
  }

  function watchAvatar() {
    applyAvatar();
    const obs = new MutationObserver(applyAvatar);
    obs.observe(document.body, { childList: true, subtree: true });
  }

  window.__webtradeReady = (async function init() {
    const tg = getTg();
    if (!isMiniApp()) {
      return;
    }
    applyTelegramTheme(tg);
    try {
      await authenticateTelegram(tg);
    } catch (e) {
      console.error("[webtrade] Telegram auth:", e);
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", watchAvatar);
    } else {
      watchAvatar();
    }
  })();
})();
