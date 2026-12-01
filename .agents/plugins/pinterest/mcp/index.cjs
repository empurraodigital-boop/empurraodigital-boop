#!/usr/bin/env node
"use strict";

/**
 * Pinterest Official REST API v5 MCP Server & Cross-Platform Engine (22 Ferramentas)
 * Empurrão Digital — PC Local & Remote Cloud CLI
 *
 * Opera sobre REST oficial api.pinterest.com/v5 (e api-sandbox.pinterest.com/v5)
 * usando apenas módulos nativos do Node.js (crypto, fs, http, path, readline, fetch)
 * com sessão criptografada AES-256-GCM.
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const readline = require("node:readline");

const DEFAULTS = {
  app_id: "1647393",
  app_name: "Empurrão Digital",
  api_version: "v5",
  default_env: "production",
  redirect_uri: "http://127.0.0.1:8790/callback",
  default_scopes: [
    "boards:read",
    "boards:write",
    "pins:read",
    "pins:write",
    "user_accounts:read",
  ],
};

const API_BASES = {
  production: "https://api.pinterest.com/v5",
  sandbox: "https://api-sandbox.pinterest.com/v5",
};

const OAUTH_AUTH_URL = "https://www.pinterest.com/oauth/";
const OAUTH_TOKEN_URL = "https://api.pinterest.com/v5/oauth/token";

let _cachedConfig = null;

function redactSecrets(text) {
  return String(text || "")
    .replace(/pina_[A-Za-z0-9_-]{12,}/g, "[REDACTED_PINTEREST_TOKEN]")
    .replace(/pinr_[A-Za-z0-9_-]{12,}/g, "[REDACTED_PINTEREST_REFRESH]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/Basic\s+[A-Za-z0-9+/=]+/gi, "Basic [REDACTED]")
    .replace(
      /(["']?(?:app_secret|client_secret|access_token|production_token|sandbox_token|refresh_token)["']?\s*[:=]\s*["']?)[^"'\s,}]+/gi,
      "$1[REDACTED]"
    );
}

function getCandidatePaths() {
  return [
    process.env.PINTEREST_SESSION_FILE,
    process.env.PINTEREST_CONFIG_FILE,
    path.join(__dirname, "pinterest-session.json"),
    path.join(__dirname, "pinterest-config.json"),
    path.join(process.cwd(), ".agents", "plugins", "pinterest", "mcp", "pinterest-session.json"),
    path.join(process.cwd(), ".agents", "plugins", "pinterest", "mcp", "pinterest-config.json"),
    "C:\\Users\\neube\\.gemini\\antigravity\\scratch\\pinterest-mcp\\pinterest-session.json",
    "C:\\Users\\neube\\.gemini\\antigravity\\scratch\\pinterest-mcp\\pinterest-config.json",
  ].filter(Boolean);
}

function decryptFile(fp) {
  const rawStr = fs.readFileSync(fp, "utf8").replace(/^\uFEFF/, "");
  const raw = JSON.parse(rawStr);
  if (raw && raw.enc && raw.iv && raw.tag && raw.key_b64) {
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      Buffer.from(raw.key_b64, "base64"),
      Buffer.from(raw.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(raw.tag, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(raw.enc, "base64")),
      decipher.final(),
    ]).toString("utf8");
    const creds = JSON.parse(plain);
    return { ...raw, ...creds };
  }
  return raw || {};
}

function loadConfig(forceReload = false) {
  if (_cachedConfig && !forceReload) return _cachedConfig;
  const merged = { ...DEFAULTS, _loaded_files: [] };
  const seen = new Set();
  const candidates = getCandidatePaths().reverse();
  for (const fp of candidates) {
    const resolved = path.resolve(fp);
    if (seen.has(resolved) || !fs.existsSync(resolved)) continue;
    seen.add(resolved);
    try {
      const data = decryptFile(resolved);
      Object.assign(merged, data);
      merged._loaded_files.push(resolved);
    } catch (err) {
      throw new Error(
        `Falha ao carregar configuração Pinterest (${resolved}): ${redactSecrets(err?.message || err)}`
      );
    }
  }
  if (process.env.PINTEREST_ACCESS_TOKEN) {
    merged.production_token = process.env.PINTEREST_ACCESS_TOKEN.trim();
    merged.access_token = merged.production_token;
  }
  if (process.env.PINTEREST_SANDBOX_TOKEN) {
    merged.sandbox_token = process.env.PINTEREST_SANDBOX_TOKEN.trim();
  }
  if (process.env.PINTEREST_ENV) {
    merged.default_env = normalizeEnv(process.env.PINTEREST_ENV);
  }
  if (process.env.PINTEREST_APP_ID) {
    merged.app_id = process.env.PINTEREST_APP_ID.trim();
  }
  _cachedConfig = merged;
  return _cachedConfig;
}

function normalizeEnv(env) {
  const val = String(env || "").trim().toLowerCase();
  if (val === "sandbox" || val === "sb") return "sandbox";
  return "production";
}

function saveEncryptedSession(sessionData, targetPath) {
  const outPath =
    targetPath ||
    process.env.PINTEREST_SESSION_FILE ||
    "C:\\Users\\neube\\.gemini\\antigravity\\scratch\\pinterest-mcp\\pinterest-session.json";
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  // Preserva campos existentes da sessão criptografada para suportar múltiplos tokens (production + sandbox)
  let existing = {};
  if (fs.existsSync(outPath)) {
    try {
      existing = decryptFile(outPath);
    } catch {}
  }

  const merged = { ...existing, ...sessionData };
  const secretPayload = {
    app_id: merged.app_id || DEFAULTS.app_id,
    app_secret: merged.app_secret || "",
    production_token: merged.production_token || "",
    sandbox_token: merged.sandbox_token || "",
    access_token: merged.production_token || merged.access_token || merged.sandbox_token || "",
    refresh_token: merged.refresh_token || "",
  };

  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(secretPayload), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  const fileObj = {
    app_id: merged.app_id || DEFAULTS.app_id,
    app_name: merged.app_name || DEFAULTS.app_name,
    api_version: merged.api_version || DEFAULTS.api_version,
    default_env: merged.default_env || DEFAULTS.default_env,
    redirect_uri: merged.redirect_uri || DEFAULTS.redirect_uri,
    username: merged.username || "",
    account_type: merged.account_type || "",
    website_url: merged.website_url || "",
    production_scopes: merged.production_scopes || [],
    sandbox_scopes: merged.sandbox_scopes || [],
    production_expires_at: merged.production_expires_at || null,
    sandbox_expires_at: merged.sandbox_expires_at || null,
    refresh_expires_at: merged.refresh_expires_at || null,
    authorized_at: new Date().toISOString(),
    enc: enc.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    key_b64: key.toString("base64"),
  };

  fs.writeFileSync(outPath, JSON.stringify(fileObj, null, 2) + "\n", "utf8");
  _cachedConfig = null;
  return outPath;
}

function selectTokenForEnv(cfg, env) {
  const targetEnv = normalizeEnv(env || cfg.default_env || "production");
  if (targetEnv === "sandbox") {
    const tok = String(cfg.sandbox_token || "").trim();
    if (!tok) {
      throw new Error(
        "Token Sandbox do Pinterest não configurado. Execute: node scripts/pinterest_cli.cjs save-token --token <TOKEN> --env sandbox"
      );
    }
    return { env: "sandbox", base: API_BASES.sandbox, token: tok };
  }
  const tok = String(cfg.production_token || cfg.access_token || "").trim();
  if (!tok) {
    throw new Error(
      "Token de Produção do Pinterest não configurado. Gere um token em https://developers.pinterest.com/apps/1647393/ (Produção limitada ou OAuth) e execute: node scripts/pinterest_cli.cjs save-token --token <TOKEN> --env production"
    );
  }
  return { env: "production", base: API_BASES.production, token: tok };
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (v.length) qs.set(k, v.join(","));
    } else {
      qs.set(k, String(v));
    }
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

async function pinterestRequest(method, apiPath, { env, query, body, headers: extraHeaders } = {}) {
  const cfg = loadConfig();
  const { env: activeEnv, base, token } = selectTokenForEnv(cfg, env);
  const cleanPath = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  const url = `${base}${cleanPath}${query ? buildQuery(query) : ""}`;

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    ...(extraHeaders || {}),
  };
  const init = { method: String(method || "GET").toUpperCase(), headers };
  if (body !== undefined && body !== null && !["GET", "HEAD"].includes(init.method)) {
    headers["Content-Type"] = "application/json";
    init.body = typeof body === "string" ? body : JSON.stringify(body);
  }

  const res = await fetch(url, init);
  const raw = await res.text();
  let parsed = null;
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    parsed = { raw };
  }

  if (!res.ok) {
    throw new Error(
      `Pinterest API ${init.method} ${cleanPath} [${activeEnv}] falhou (${res.status}): ${redactSecrets(
        raw || res.statusText
      )}`
    );
  }
  return parsed;
}

function inferImageMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

function readLocalFileBase64(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Arquivo local não encontrado: ${abs}`);
  }
  return {
    contentType: inferImageMime(abs),
    data: fs.readFileSync(abs).toString("base64"),
  };
}

function defaultAnalyticsDates(startDate, endDate) {
  const end = endDate || new Date().toISOString().slice(0, 10);
  if (startDate) return { start_date: startDate, end_date: end };
  const d = new Date(Date.now() - 30 * 86400 * 1000);
  return { start_date: d.toISOString().slice(0, 10), end_date: end };
}

async function probeToken(token, env) {
  const base = API_BASES[normalizeEnv(env)];
  try {
    const res = await fetch(`${base}/user_account`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    const raw = await res.text();
    let parsed = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      parsed = { raw };
    }
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: { message: redactSecrets(err?.message || String(err)) },
    };
  }
}

async function saveAccessToken({
  accessToken,
  env = "production",
  appId,
  appSecret,
  scopes,
  expiresAt,
  expiresIn = 2592000,
  sessionOutPath,
}) {
  const token = String(accessToken || "").trim();
  if (!token) {
    throw new Error("Token obrigatório. Informe --token <PINTEREST_ACCESS_TOKEN>.");
  }
  const targetEnv = normalizeEnv(env);
  const resolvedExpiresAt =
    expiresAt || new Date(Date.now() + Number(expiresIn || 2592000) * 1000).toISOString();

  const probe = await probeToken(token, targetEnv);
  const cfg = loadConfig(true);
  const scopeList =
    Array.isArray(scopes) && scopes.length
      ? scopes
      : targetEnv === "sandbox"
        ? DEFAULTS.default_scopes
        : ["boards:read", "pins:read", "user_accounts:read"];

  const patch = {
    app_id: appId || cfg.app_id || DEFAULTS.app_id,
    app_secret: appSecret || cfg.app_secret || "",
  };
  if (targetEnv === "sandbox") {
    patch.sandbox_token = token;
    patch.sandbox_expires_at = resolvedExpiresAt;
    patch.sandbox_scopes = scopeList;
  } else {
    patch.production_token = token;
    patch.production_expires_at = resolvedExpiresAt;
    patch.production_scopes = scopeList;
  }

  if (probe.ok && probe.data && probe.data.username) {
    patch.username = probe.data.username;
    patch.account_type = probe.data.account_type || "";
    patch.website_url = probe.data.website_url || "";
  }

  const savedPath = saveEncryptedSession(patch, sessionOutPath);

  return {
    saved: true,
    env: targetEnv,
    app_id: patch.app_id,
    session_file: savedPath,
    live_verified: probe.ok,
    http_status: probe.status,
    username: probe.ok ? probe.data.username || null : null,
    account_type: probe.ok ? probe.data.account_type || null : null,
    expires_at: resolvedExpiresAt,
    scopes: scopeList,
    api_response: probe.ok ? probe.data : redactSecrets(JSON.stringify(probe.data)),
  };
}

async function runOAuthSetup({ appId, appSecret, scopes, port = 8790, sessionOutPath }) {
  if (!appId || !appSecret) {
    throw new Error(
      "Informe --app-id <ID> e --app-secret <CHAVE_SECRETA> (disponível no Pinterest Developers após aprovação de Trial/Standard Access)."
    );
  }
  const cfg = loadConfig();
  const redirectUri = `http://127.0.0.1:${port}/callback`;
  const scopeList = Array.isArray(scopes) && scopes.length ? scopes : cfg.default_scopes || DEFAULTS.default_scopes;
  const state = crypto.randomBytes(16).toString("hex");

  const authParams = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: scopeList.join(","),
    state,
  });
  const authUrl = `${OAUTH_AUTH_URL}?${authParams.toString()}`;

  const server = http.createServer();
  console.error("\n=== AUTORIZAÇÃO OAUTH 2.0 DO PINTEREST ===");
  console.error("1. Abra esta URL no Chrome/Edge do Windows logado no Pinterest:\n");
  console.error(`   ${authUrl}\n`);
  console.error(`2. Aguardando callback em ${redirectUri} ...`);

  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      server.close();
      reject(new Error("Tempo esgotado (30 min) aguardando autorização no navegador."));
    }, 1_800_000);

    server.on("request", (req, res) => {
      try {
        const u = new URL(req.url || "/", `http://127.0.0.1:${port}`);
        if (u.pathname !== "/callback") {
          res.writeHead(404);
          res.end("Not found");
          return;
        }
        const errParam = u.searchParams.get("error");
        const errDesc = u.searchParams.get("error_description");
        if (errParam) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(`<h1>Autorização recusada</h1><p>${errParam}: ${errDesc || ""}</p>`);
          clearTimeout(timer);
          server.close();
          reject(new Error(`OAuth Pinterest erro: ${errParam} (${errDesc || ""})`));
          return;
        }
        const authCode = u.searchParams.get("code");
        const retState = u.searchParams.get("state");
        if (!authCode || retState !== state) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end("<h1>State inválido ou código ausente.</h1>");
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end("<h1>Pinterest autorizado com sucesso!</h1><p>Pode fechar esta aba e voltar ao Antigravity.</p>");
        clearTimeout(timer);
        server.close();
        resolve(authCode);
      } catch (e) {
        clearTimeout(timer);
        server.close();
        reject(e);
      }
    });
    server.listen(port, "127.0.0.1");
  });

  const basic = Buffer.from(`${appId}:${appSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    continuous_refresh: "true",
  });

  const tokenRes = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(`Falha ao trocar código por token: ${redactSecrets(JSON.stringify(tokenJson))}`);
  }

  const expiresIn = Number(tokenJson.expires_in || 2592000);
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
  const refreshExpiresAt = tokenJson.refresh_token_expires_in
    ? new Date(Date.now() + Number(tokenJson.refresh_token_expires_in) * 1000).toISOString()
    : null;

  const probe = await probeToken(tokenJson.access_token, "production");
  const savedPath = saveEncryptedSession(
    {
      app_id: appId,
      app_secret: appSecret,
      production_token: tokenJson.access_token,
      refresh_token: tokenJson.refresh_token || "",
      production_scopes: tokenJson.scope
        ? String(tokenJson.scope).split(/[,\s]+/).filter(Boolean)
        : scopeList,
      production_expires_at: expiresAt,
      refresh_expires_at: refreshExpiresAt,
      redirect_uri: redirectUri,
      username: probe.ok ? probe.data.username || "" : "",
      account_type: probe.ok ? probe.data.account_type || "" : "",
      website_url: probe.ok ? probe.data.website_url || "" : "",
    },
    sessionOutPath
  );

  return {
    authenticated: true,
    live_verified: probe.ok,
    session_file: savedPath,
    app_id: appId,
    username: probe.ok ? probe.data.username || null : null,
    expires_at: expiresAt,
    scopes: tokenJson.scope || scopeList.join(","),
  };
}

async function refreshAccessToken({ sessionOutPath } = {}) {
  const cfg = loadConfig(true);
  if (!cfg.app_id || !cfg.app_secret || !cfg.refresh_token) {
    throw new Error(
      "Refresh automático requer app_id, app_secret e refresh_token obtidos via OAuth (auth-setup)."
    );
  }
  const basic = Buffer.from(`${cfg.app_id}:${cfg.app_secret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: cfg.refresh_token,
  });
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(`Falha ao renovar token Pinterest: ${redactSecrets(JSON.stringify(json))}`);
  }
  const expiresAt = new Date(Date.now() + Number(json.expires_in || 2592000) * 1000).toISOString();
  const savedPath = saveEncryptedSession(
    {
      production_token: json.access_token,
      refresh_token: json.refresh_token || cfg.refresh_token,
      production_expires_at: expiresAt,
    },
    sessionOutPath
  );
  return {
    refreshed: true,
    session_file: savedPath,
    expires_at: expiresAt,
  };
}

const ENV_PROP = {
  type: "string",
  enum: ["production", "sandbox"],
  description: "Ambiente da API v5 (padrão: production).",
};

const TOOLS = [
  {
    name: "pinterest_auth_status",
    description:
      "Verifica configuração, tokens criptografados (produção e sandbox), validade e status ao vivo na Pinterest API v5.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pinterest_get_user_account",
    description: "Retorna dados da conta Pinterest autenticada (username, tipo, seguidores, contagem de pins e pastas).",
    inputSchema: { type: "object", properties: { env: ENV_PROP } },
  },
  {
    name: "pinterest_get_user_analytics",
    description: "Retorna métricas orgânicas da conta Pinterest (impressões, cliques de saída, cliques no pin, salvamentos).",
    inputSchema: {
      type: "object",
      properties: {
        start_date: { type: "string", description: "YYYY-MM-DD (padrão: 30 dias atrás)." },
        end_date: { type: "string", description: "YYYY-MM-DD (padrão: hoje)." },
        from_claimed_content: { type: "string", enum: ["OTHER", "CLAIMED"] },
        pin_format: { type: "string", enum: ["ALL", "ORGANIC_IMAGE", "ORGANIC_PRODUCT", "ORGANIC_VIDEO", "ADS_STANDARD", "ADS_PRODUCT", "ADS_VIDEO", "ADS_IDEA"] },
        metric_types: { type: "array", items: { type: "string" } },
        split_field: { type: "string", enum: ["NO_SPLIT", "APP_TYPE", "OWNED_CONTENT", "SOURCE"] },
        env: ENV_PROP,
      },
    },
  },
  {
    name: "pinterest_get_top_pins_analytics",
    description: "Lista os Pins com melhor desempenho no período por impressões, cliques ou salvamentos.",
    inputSchema: {
      type: "object",
      properties: {
        start_date: { type: "string" },
        end_date: { type: "string" },
        sort_by: {
          type: "string",
          enum: ["ENGAGEMENT", "IMPRESSION", "OUTBOUND_CLICK", "PIN_CLICK", "SAVE"],
          description: "Critério de ordenação (padrão: IMPRESSION).",
        },
        num_of_pins: { type: "integer", description: "1 a 50 (padrão: 25)." },
        env: ENV_PROP,
      },
    },
  },
  {
    name: "pinterest_list_boards",
    description: "Lista as pastas (boards) da conta autenticada.",
    inputSchema: {
      type: "object",
      properties: {
        page_size: { type: "integer" },
        bookmark: { type: "string" },
        privacy: { type: "string", enum: ["ALL", "PUBLIC", "PROTECTED", "SECRET"] },
        env: ENV_PROP,
      },
    },
  },
  {
    name: "pinterest_get_board",
    description: "Obtém detalhes de uma pasta (board) pelo board_id.",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        env: ENV_PROP,
      },
      required: ["board_id"],
    },
  },
  {
    name: "pinterest_create_board",
    description: "Cria uma nova pasta (board) no Pinterest.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        privacy: { type: "string", enum: ["PUBLIC", "SECRET", "PROTECTED"] },
        env: ENV_PROP,
      },
      required: ["name"],
    },
  },
  {
    name: "pinterest_update_board",
    description: "Atualiza nome, descrição ou privacidade de uma pasta (board).",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        privacy: { type: "string", enum: ["PUBLIC", "SECRET"] },
        env: ENV_PROP,
      },
      required: ["board_id"],
    },
  },
  {
    name: "pinterest_delete_board",
    description: "Exclui uma pasta (board) pelo board_id.",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        env: ENV_PROP,
      },
      required: ["board_id"],
    },
  },
  {
    name: "pinterest_list_board_sections",
    description: "Lista seções (subpastas) dentro de um board.",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        page_size: { type: "integer" },
        bookmark: { type: "string" },
        env: ENV_PROP,
      },
      required: ["board_id"],
    },
  },
  {
    name: "pinterest_create_board_section",
    description: "Cria uma nova seção (subpasta) dentro de um board.",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        name: { type: "string" },
        env: ENV_PROP,
      },
      required: ["board_id", "name"],
    },
  },
  {
    name: "pinterest_list_board_pins",
    description: "Lista os Pins de um board específico.",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        page_size: { type: "integer" },
        bookmark: { type: "string" },
        env: ENV_PROP,
      },
      required: ["board_id"],
    },
  },
  {
    name: "pinterest_list_pins",
    description: "Lista os Pins da conta autenticada.",
    inputSchema: {
      type: "object",
      properties: {
        page_size: { type: "integer" },
        bookmark: { type: "string" },
        pin_filter: { type: "string", enum: ["exclude_native", "exclude_repins", "has_been_promoted"] },
        env: ENV_PROP,
      },
    },
  },
  {
    name: "pinterest_get_pin",
    description: "Obtém detalhes completos de um Pin pelo pin_id.",
    inputSchema: {
      type: "object",
      properties: {
        pin_id: { type: "string" },
        env: ENV_PROP,
      },
      required: ["pin_id"],
    },
  },
  {
    name: "pinterest_create_pin",
    description: "Publica um Pin de imagem (via image_url pública ou image_path local em base64) em um board.",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        board_section_id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        link: { type: "string" },
        alt_text: { type: "string" },
        dominant_color: { type: "string" },
        note: { type: "string" },
        image_url: { type: "string" },
        image_path: { type: "string" },
        env: ENV_PROP,
      },
      required: ["board_id"],
    },
  },
  {
    name: "pinterest_create_carousel_pin",
    description: "Publica um Pin carrossel com múltiplas imagens (image_urls ou image_paths locais).",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        board_section_id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        link: { type: "string" },
        alt_text: { type: "string" },
        image_urls: { type: "array", items: { type: "string" } },
        image_paths: { type: "array", items: { type: "string" } },
        env: ENV_PROP,
      },
      required: ["board_id"],
    },
  },
  {
    name: "pinterest_create_video_pin",
    description: "Faz upload completo de vídeo MP4 (registro -> upload S3 -> processamento) e publica Video Pin.",
    inputSchema: {
      type: "object",
      properties: {
        board_id: { type: "string" },
        board_section_id: { type: "string" },
        video_path: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        link: { type: "string" },
        alt_text: { type: "string" },
        cover_image_url: { type: "string" },
        cover_image_path: { type: "string" },
        cover_image_key_frame_time: { type: "integer", description: "Milissegundos do frame de capa (padrão 0)." },
        env: ENV_PROP,
      },
      required: ["board_id", "video_path"],
    },
  },
  {
    name: "pinterest_update_pin",
    description: "Atualiza título, descrição, link, alt_text ou pasta de um Pin existente.",
    inputSchema: {
      type: "object",
      properties: {
        pin_id: { type: "string" },
        board_id: { type: "string" },
        board_section_id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        link: { type: "string" },
        alt_text: { type: "string" },
        env: ENV_PROP,
      },
      required: ["pin_id"],
    },
  },
  {
    name: "pinterest_delete_pin",
    description: "Exclui um Pin pelo pin_id.",
    inputSchema: {
      type: "object",
      properties: {
        pin_id: { type: "string" },
        env: ENV_PROP,
      },
      required: ["pin_id"],
    },
  },
  {
    name: "pinterest_get_pin_analytics",
    description: "Retorna métricas detalhadas de um Pin específico (impressões, cliques e salvamentos).",
    inputSchema: {
      type: "object",
      properties: {
        pin_id: { type: "string" },
        start_date: { type: "string" },
        end_date: { type: "string" },
        metric_types: { type: "array", items: { type: "string" } },
        env: ENV_PROP,
      },
      required: ["pin_id"],
    },
  },
  {
    name: "pinterest_search_user_pins",
    description: "Busca Pins dentro da conta autenticada do usuário por palavra-chave.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        bookmark: { type: "string" },
        env: ENV_PROP,
      },
      required: ["query"],
    },
  },
  {
    name: "pinterest_raw_request",
    description: "Executa qualquer endpoint oficial da Pinterest API v5 (/v5/...).",
    inputSchema: {
      type: "object",
      properties: {
        method: { type: "string", enum: ["GET", "POST", "PATCH", "PUT", "DELETE"] },
        path: { type: "string", description: "Ex: /boards ou /pins/123" },
        query: { type: "object" },
        body: { type: "object" },
        env: ENV_PROP,
      },
      required: ["method", "path"],
    },
  },
];

async function executeTool(name, args = {}) {
  const cfg = loadConfig(true);

  switch (name) {
    case "pinterest_auth_status": {
      const hasProd = Boolean(cfg.production_token || cfg.access_token);
      const hasSandbox = Boolean(cfg.sandbox_token);
      const prodProbe = hasProd
        ? await probeToken(cfg.production_token || cfg.access_token, "production")
        : null;
      const sandboxProbe = hasSandbox
        ? await probeToken(cfg.sandbox_token, "sandbox")
        : null;

      return {
        configured: hasProd || hasSandbox,
        app_id: cfg.app_id || DEFAULTS.app_id,
        app_name: cfg.app_name || DEFAULTS.app_name,
        api_version: cfg.api_version || DEFAULTS.api_version,
        default_env: cfg.default_env || DEFAULTS.default_env,
        redirect_uri: cfg.redirect_uri || DEFAULTS.redirect_uri,
        production: {
          has_token: hasProd,
          expires_at: cfg.production_expires_at || null,
          expired: cfg.production_expires_at ? Date.now() > Date.parse(cfg.production_expires_at) : null,
          scopes: cfg.production_scopes || [],
          live_verified: Boolean(prodProbe?.ok),
          http_status: prodProbe?.status || null,
          profile: prodProbe?.ok ? prodProbe.data : prodProbe?.data || null,
        },
        sandbox: {
          has_token: hasSandbox,
          expires_at: cfg.sandbox_expires_at || null,
          expired: cfg.sandbox_expires_at ? Date.now() > Date.parse(cfg.sandbox_expires_at) : null,
          scopes: cfg.sandbox_scopes || [],
          live_verified: Boolean(sandboxProbe?.ok),
          http_status: sandboxProbe?.status || null,
          response: sandboxProbe?.data || null,
        },
        loaded_files: cfg._loaded_files,
      };
    }

    case "pinterest_get_user_account":
      return pinterestRequest("GET", "/user_account", { env: args.env });

    case "pinterest_get_user_analytics": {
      const dates = defaultAnalyticsDates(args.start_date, args.end_date);
      return pinterestRequest("GET", "/user_account/analytics", {
        env: args.env,
        query: {
          start_date: dates.start_date,
          end_date: dates.end_date,
          from_claimed_content: args.from_claimed_content,
          pin_format: args.pin_format,
          split_field: args.split_field,
          metric_types:
            Array.isArray(args.metric_types) && args.metric_types.length
              ? args.metric_types.join(",")
              : "IMPRESSION,OUTBOUND_CLICK,PIN_CLICK,SAVE",
        },
      });
    }

    case "pinterest_get_top_pins_analytics": {
      const dates = defaultAnalyticsDates(args.start_date, args.end_date);
      return pinterestRequest("GET", "/user_account/analytics/top_pins", {
        env: args.env,
        query: {
          start_date: dates.start_date,
          end_date: dates.end_date,
          sort_by: args.sort_by || "IMPRESSION",
          num_of_pins: args.num_of_pins || 25,
        },
      });
    }

    case "pinterest_list_boards":
      return pinterestRequest("GET", "/boards", {
        env: args.env,
        query: {
          page_size: args.page_size || 25,
          bookmark: args.bookmark,
          privacy: args.privacy,
        },
      });

    case "pinterest_get_board":
      return pinterestRequest("GET", `/boards/${encodeURIComponent(args.board_id)}`, { env: args.env });

    case "pinterest_create_board":
      return pinterestRequest("POST", "/boards", {
        env: args.env,
        body: {
          name: args.name,
          description: args.description || "",
          privacy: args.privacy || "PUBLIC",
        },
      });

    case "pinterest_update_board": {
      const payload = {};
      if (args.name !== undefined) payload.name = args.name;
      if (args.description !== undefined) payload.description = args.description;
      if (args.privacy !== undefined) payload.privacy = args.privacy;
      return pinterestRequest("PATCH", `/boards/${encodeURIComponent(args.board_id)}`, {
        env: args.env,
        body: payload,
      });
    }

    case "pinterest_delete_board":
      return pinterestRequest("DELETE", `/boards/${encodeURIComponent(args.board_id)}`, { env: args.env });

    case "pinterest_list_board_sections":
      return pinterestRequest("GET", `/boards/${encodeURIComponent(args.board_id)}/sections`, {
        env: args.env,
        query: { page_size: args.page_size || 25, bookmark: args.bookmark },
      });

    case "pinterest_create_board_section":
      return pinterestRequest("POST", `/boards/${encodeURIComponent(args.board_id)}/sections`, {
        env: args.env,
        body: { name: args.name },
      });

    case "pinterest_list_board_pins":
      return pinterestRequest("GET", `/boards/${encodeURIComponent(args.board_id)}/pins`, {
        env: args.env,
        query: { page_size: args.page_size || 25, bookmark: args.bookmark },
      });

    case "pinterest_list_pins":
      return pinterestRequest("GET", "/pins", {
        env: args.env,
        query: {
          page_size: args.page_size || 25,
          bookmark: args.bookmark,
          pin_filter: args.pin_filter,
        },
      });

    case "pinterest_get_pin":
      return pinterestRequest("GET", `/pins/${encodeURIComponent(args.pin_id)}`, { env: args.env });

    case "pinterest_create_pin": {
      let mediaSource;
      if (args.image_url) {
        mediaSource = { source_type: "image_url", url: args.image_url };
      } else if (args.image_path) {
        const img = readLocalFileBase64(args.image_path);
        mediaSource = {
          source_type: "image_base64",
          content_type: img.contentType,
          data: img.data,
        };
      } else {
        throw new Error("Informe image_url ou image_path para criar o Pin.");
      }

      const payload = {
        board_id: args.board_id,
        media_source: mediaSource,
      };
      if (args.board_section_id) payload.board_section_id = args.board_section_id;
      if (args.title) payload.title = args.title;
      if (args.description) payload.description = args.description;
      if (args.link) payload.link = args.link;
      if (args.alt_text) payload.alt_text = args.alt_text;
      if (args.dominant_color) payload.dominant_color = args.dominant_color;
      if (args.note) payload.note = args.note;

      return pinterestRequest("POST", "/pins", { env: args.env, body: payload });
    }

    case "pinterest_create_carousel_pin": {
      const urls = Array.isArray(args.image_urls) ? args.image_urls.filter(Boolean) : [];
      const paths = Array.isArray(args.image_paths) ? args.image_paths.filter(Boolean) : [];
      let mediaSource;
      if (urls.length >= 2) {
        mediaSource = {
          source_type: "multiple_image_urls",
          items: urls.map((u) => ({ url: u })),
        };
      } else if (paths.length >= 2) {
        mediaSource = {
          source_type: "multiple_image_base64",
          items: paths.map((p) => {
            const img = readLocalFileBase64(p);
            return { content_type: img.contentType, data: img.data };
          }),
        };
      } else {
        throw new Error("Carrossel exige ao menos 2 imagens via image_urls ou image_paths.");
      }

      const payload = { board_id: args.board_id, media_source: mediaSource };
      if (args.board_section_id) payload.board_section_id = args.board_section_id;
      if (args.title) payload.title = args.title;
      if (args.description) payload.description = args.description;
      if (args.link) payload.link = args.link;
      if (args.alt_text) payload.alt_text = args.alt_text;

      return pinterestRequest("POST", "/pins", { env: args.env, body: payload });
    }

    case "pinterest_create_video_pin": {
      const absVideo = path.resolve(args.video_path);
      if (!fs.existsSync(absVideo)) {
        throw new Error(`Vídeo não encontrado: ${absVideo}`);
      }
      const reg = await pinterestRequest("POST", "/media", {
        env: args.env,
        body: { media_type: "video" },
      });
      if (!reg.media_id || !reg.upload_url) {
        throw new Error(`Resposta inesperada ao registrar vídeo: ${JSON.stringify(reg)}`);
      }

      const form = new FormData();
      if (reg.upload_parameters && typeof reg.upload_parameters === "object") {
        for (const [k, v] of Object.entries(reg.upload_parameters)) {
          form.append(k, String(v));
        }
      }
      const videoBuf = fs.readFileSync(absVideo);
      form.append("file", new Blob([videoBuf], { type: "video/mp4" }), path.basename(absVideo));

      const s3Res = await fetch(reg.upload_url, { method: "POST", body: form });
      if (!s3Res.ok) {
        const s3Err = await s3Res.text();
        throw new Error(`Upload do vídeo S3 falhou (${s3Res.status}): ${s3Err}`);
      }

      let mediaStatus = null;
      for (let i = 0; i < 45; i++) {
        mediaStatus = await pinterestRequest("GET", `/media/${encodeURIComponent(reg.media_id)}`, {
          env: args.env,
        });
        if (mediaStatus.status === "succeeded") break;
        if (mediaStatus.status === "failed") {
          throw new Error(`Processamento de vídeo falhou: ${JSON.stringify(mediaStatus)}`);
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      if (mediaStatus?.status !== "succeeded") {
        throw new Error(`Tempo esgotado aguardando processamento do vídeo (${reg.media_id}).`);
      }

      const mediaSource = { source_type: "video_id", media_id: reg.media_id };
      if (args.cover_image_url) {
        mediaSource.cover_image_url = args.cover_image_url;
      } else if (args.cover_image_path) {
        const cov = readLocalFileBase64(args.cover_image_path);
        mediaSource.cover_image_content_type = cov.contentType;
        mediaSource.cover_image_data = cov.data;
      } else {
        mediaSource.cover_image_key_frame_time = Number(args.cover_image_key_frame_time || 0);
      }

      const payload = { board_id: args.board_id, media_source: mediaSource };
      if (args.board_section_id) payload.board_section_id = args.board_section_id;
      if (args.title) payload.title = args.title;
      if (args.description) payload.description = args.description;
      if (args.link) payload.link = args.link;
      if (args.alt_text) payload.alt_text = args.alt_text;

      return pinterestRequest("POST", "/pins", { env: args.env, body: payload });
    }

    case "pinterest_update_pin": {
      const payload = {};
      for (const k of ["board_id", "board_section_id", "title", "description", "link", "alt_text"]) {
        if (args[k] !== undefined) payload[k] = args[k];
      }
      return pinterestRequest("PATCH", `/pins/${encodeURIComponent(args.pin_id)}`, {
        env: args.env,
        body: payload,
      });
    }

    case "pinterest_delete_pin":
      return pinterestRequest("DELETE", `/pins/${encodeURIComponent(args.pin_id)}`, { env: args.env });

    case "pinterest_get_pin_analytics": {
      const dates = defaultAnalyticsDates(args.start_date, args.end_date);
      return pinterestRequest("GET", `/pins/${encodeURIComponent(args.pin_id)}/analytics`, {
        env: args.env,
        query: {
          start_date: dates.start_date,
          end_date: dates.end_date,
          metric_types:
            Array.isArray(args.metric_types) && args.metric_types.length
              ? args.metric_types.join(",")
              : "IMPRESSION,OUTBOUND_CLICK,PIN_CLICK,SAVE",
        },
      });
    }

    case "pinterest_search_user_pins":
      return pinterestRequest("GET", "/search/user/pins", {
        env: args.env,
        query: { query: args.query, bookmark: args.bookmark },
      });

    case "pinterest_raw_request":
      return pinterestRequest(args.method || "GET", args.path, {
        env: args.env,
        query: args.query,
        body: args.body,
      });

    default:
      throw new Error(`Ferramenta Pinterest desconhecida: ${name}`);
  }
}

function startMcpServer() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  const write = (obj) => process.stdout.write(JSON.stringify(obj) + "\n");

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      return;
    }
    const { id, method, params } = req;
    if (method === "notifications/initialized" || id === undefined) return;

    try {
      if (method === "initialize") {
        write({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: params?.protocolVersion || "2024-11-05",
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "pinterest", version: "1.0.0" },
            instructions:
              "Servidor MCP Oficial Pinterest REST API v5 (22 ferramentas) pré-configurado para Empurrão Digital (App 1647393).",
          },
        });
      } else if (method === "tools/list") {
        write({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      } else if (method === "tools/call") {
        const result = await executeTool(params?.name, params?.arguments || {});
        write({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
        });
      } else {
        write({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
      }
    } catch (err) {
      write({
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: `Erro Pinterest MCP: ${redactSecrets(err?.message || String(err))}` }],
        },
      });
    }
  });
}

if (require.main === module) {
  startMcpServer();
}

module.exports = {
  TOOLS,
  executeTool,
  loadConfig,
  saveEncryptedSession,
  saveAccessToken,
  runOAuthSetup,
  refreshAccessToken,
  DEFAULTS,
};
