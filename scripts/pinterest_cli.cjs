#!/usr/bin/env node
"use strict";

/**
 * Pinterest Official REST API v5 Cloud & Local CLI — Empurrão Digital (22 Ferramentas)
 *
 * Exemplos:
 *   node scripts/pinterest_cli.cjs status
 *   node scripts/pinterest_cli.cjs save-token --token <TOKEN> [--env production|sandbox]
 *   node scripts/pinterest_cli.cjs auth-setup --app-id 1647393 --app-secret <SECRET>
 *   node scripts/pinterest_cli.cjs profile [--env production|sandbox]
 *   node scripts/pinterest_cli.cjs boards [--env production|sandbox]
 *   node scripts/pinterest_cli.cjs create-board --name "Marketing" --desc "..."
 *   node scripts/pinterest_cli.cjs create-pin --board-id <ID> --title "Título" --image banner.png --link https://empurraodigital.com.br
 *   node scripts/pinterest_cli.cjs create-carousel --board-id <ID> --title "Carrossel" --images a.png,b.png
 *   node scripts/pinterest_cli.cjs create-video --board-id <ID> --title "Vídeo" --video reel.mp4
 *   node scripts/pinterest_cli.cjs tools [filtro]
 *   node scripts/pinterest_cli.cjs schema <nome_da_tool>
 *   node scripts/pinterest_cli.cjs call <nome_da_tool> '<json_args>' | --args-file <arquivo.json>
 */

const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const PLUGIN_MCP_DIR = path.join(REPO_ROOT, ".agents", "plugins", "pinterest", "mcp");

if (!process.env.PINTEREST_SESSION_FILE) {
  const localSess = path.join(PLUGIN_MCP_DIR, "pinterest-session.json");
  if (fs.existsSync(localSess)) process.env.PINTEREST_SESSION_FILE = localSess;
}
if (!process.env.PINTEREST_CONFIG_FILE) {
  const localCfg = path.join(PLUGIN_MCP_DIR, "pinterest-config.json");
  if (fs.existsSync(localCfg)) process.env.PINTEREST_CONFIG_FILE = localCfg;
}

const enginePath = fs.existsSync(path.join(PLUGIN_MCP_DIR, "index.cjs"))
  ? path.join(PLUGIN_MCP_DIR, "index.cjs")
  : "C:\\Users\\neube\\.gemini\\antigravity\\scratch\\pinterest-mcp\\index.cjs";

const { TOOLS, executeTool, runOAuthSetup, saveAccessToken, refreshAccessToken } = require(enginePath);

function parseFlags(argsList) {
  const positional = [];
  const opts = { image_urls: [], image_paths: [] };
  for (let i = 0; i < argsList.length; i++) {
    const a = argsList[i];
    if (a === "--token" && argsList[i + 1]) {
      opts.token = argsList[++i];
    } else if (a === "--env" && argsList[i + 1]) {
      opts.env = argsList[++i];
    } else if (a === "--expires-at" && argsList[i + 1]) {
      opts.expires_at = argsList[++i];
    } else if (a === "--app-id" && argsList[i + 1]) {
      opts.app_id = argsList[++i];
    } else if (a === "--app-secret" && argsList[i + 1]) {
      opts.app_secret = argsList[++i];
    } else if (a === "--scopes" && argsList[i + 1]) {
      opts.scopes = argsList[++i].split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
    } else if (a === "--port" && argsList[i + 1]) {
      opts.port = Number(argsList[++i]);
    } else if (a === "--board-id" && argsList[i + 1]) {
      opts.board_id = argsList[++i];
    } else if (a === "--section-id" && argsList[i + 1]) {
      opts.board_section_id = argsList[++i];
    } else if (a === "--pin-id" && argsList[i + 1]) {
      opts.pin_id = argsList[++i];
    } else if (a === "--name" && argsList[i + 1]) {
      opts.name = argsList[++i];
    } else if (a === "--title" && argsList[i + 1]) {
      opts.title = argsList[++i];
    } else if ((a === "--desc" || a === "--description") && argsList[i + 1]) {
      opts.description = argsList[++i];
    } else if (a === "--desc-file" && argsList[i + 1]) {
      opts.description = fs.readFileSync(argsList[++i], "utf8").replace(/^\uFEFF/, "");
    } else if (a === "--link" && argsList[i + 1]) {
      opts.link = argsList[++i];
    } else if (a === "--alt" && argsList[i + 1]) {
      opts.alt_text = argsList[++i];
    } else if (a === "--privacy" && argsList[i + 1]) {
      opts.privacy = argsList[++i];
    } else if (a === "--image" && argsList[i + 1]) {
      const val = argsList[++i];
      if (/^https?:\/\//i.test(val)) opts.image_url = val;
      else opts.image_path = val;
    } else if (a === "--image-url" && argsList[i + 1]) {
      opts.image_url = argsList[++i];
    } else if (a === "--images" && argsList[i + 1]) {
      for (const item of argsList[++i].split(",").map((s) => s.trim()).filter(Boolean)) {
        if (/^https?:\/\//i.test(item)) opts.image_urls.push(item);
        else opts.image_paths.push(item);
      }
    } else if (a === "--video" && argsList[i + 1]) {
      opts.video_path = argsList[++i];
    } else if (a === "--cover" && argsList[i + 1]) {
      const val = argsList[++i];
      if (/^https?:\/\//i.test(val)) opts.cover_image_url = val;
      else opts.cover_image_path = val;
    } else if (a === "--start" && argsList[i + 1]) {
      opts.start_date = argsList[++i];
    } else if (a === "--end" && argsList[i + 1]) {
      opts.end_date = argsList[++i];
    } else if (a === "--query" && argsList[i + 1]) {
      opts.query = argsList[++i];
    } else if (a === "--page-size" && argsList[i + 1]) {
      opts.page_size = Number(argsList[++i]);
    } else if (!a.startsWith("--")) {
      positional.push(a);
    }
  }
  return { positional, opts };
}

function printUsage() {
  console.log(
    [
      "Pinterest Official REST API v5 CLI (22 Ferramentas) — Empurrão Digital (App 1647393)",
      "",
      "Comandos principais:",
      "  node scripts/pinterest_cli.cjs status",
      "  node scripts/pinterest_cli.cjs save-token --token <TOKEN> [--env production|sandbox] [--expires-at <ISO>]",
      "  node scripts/pinterest_cli.cjs auth-setup --app-id <ID> --app-secret <SECRET> [--port 8790]",
      "  node scripts/pinterest_cli.cjs refresh",
      "  node scripts/pinterest_cli.cjs profile [--env production|sandbox]",
      "  node scripts/pinterest_cli.cjs analytics [--start YYYY-MM-DD --end YYYY-MM-DD] [--env production|sandbox]",
      "  node scripts/pinterest_cli.cjs boards [--page-size 25] [--env production|sandbox]",
      "  node scripts/pinterest_cli.cjs create-board --name \"<nome>\" [--desc \"...\"] [--privacy PUBLIC|SECRET]",
      "  node scripts/pinterest_cli.cjs pins [--page-size 25] [--env production|sandbox]",
      "  node scripts/pinterest_cli.cjs create-pin --board-id <ID> --image <url_ou_arquivo> [--title \"...\"] [--desc \"...\"] [--link <url>]",
      "  node scripts/pinterest_cli.cjs create-carousel --board-id <ID> --images <a.png,b.png> [--title \"...\"] [--desc \"...\"]",
      "  node scripts/pinterest_cli.cjs create-video --board-id <ID> --video <arquivo.mp4> [--cover <img.png>] [--title \"...\"]",
      "  node scripts/pinterest_cli.cjs pin-analytics --pin-id <ID> [--start YYYY-MM-DD --end YYYY-MM-DD]",
      "  node scripts/pinterest_cli.cjs search \"<palavra_chave>\" [--env production|sandbox]",
      "  node scripts/pinterest_cli.cjs tools [filtro]",
      "  node scripts/pinterest_cli.cjs schema <nome_da_tool>",
      "  node scripts/pinterest_cli.cjs call <nome_da_tool> '<json_args>' | --args-file <arquivo.json>",
    ].join("\n")
  );
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0] || "help";

  if (cmd === "help" || cmd === "--help" || cmd === "-h") {
    printUsage();
    return;
  }

  if (cmd === "tools") {
    const filter = (argv[1] || "").toLowerCase();
    const list = TOOLS.filter(
      (t) =>
        !filter ||
        t.name.toLowerCase().includes(filter) ||
        String(t.description || "").toLowerCase().includes(filter)
    ).map((t) => ({ name: t.name, description: t.description }));
    console.log(JSON.stringify({ count: list.length, tools: list }, null, 2));
    return;
  }

  if (cmd === "schema") {
    const found = TOOLS.find((t) => t.name === argv[1]);
    if (!found) {
      console.error(`Ferramenta não encontrada: ${argv[1]}. Use 'tools' para listar.`);
      process.exit(1);
    }
    console.log(
      JSON.stringify({ name: found.name, description: found.description, inputSchema: found.inputSchema }, null, 2)
    );
    return;
  }

  if (cmd === "status" || cmd === "auth-status") {
    console.log(JSON.stringify(await executeTool("pinterest_auth_status", {}), null, 2));
    return;
  }

  if (cmd === "save-token") {
    const { positional, opts } = parseFlags(argv.slice(1));
    const res = await saveAccessToken({
      accessToken: opts.token || positional[0] || process.env.PINTEREST_ACCESS_TOKEN,
      env: opts.env || "production",
      appId: opts.app_id,
      appSecret: opts.app_secret,
      scopes: opts.scopes,
      expiresAt: opts.expires_at,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "auth-setup") {
    const { opts } = parseFlags(argv.slice(1));
    const res = await runOAuthSetup({
      appId: opts.app_id || process.env.PINTEREST_APP_ID || "1647393",
      appSecret: opts.app_secret || process.env.PINTEREST_APP_SECRET,
      scopes: opts.scopes,
      port: opts.port || 8790,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "refresh") {
    console.log(JSON.stringify(await refreshAccessToken(), null, 2));
    return;
  }

  if (cmd === "profile" || cmd === "me") {
    const { opts } = parseFlags(argv.slice(1));
    console.log(JSON.stringify(await executeTool("pinterest_get_user_account", { env: opts.env }), null, 2));
    return;
  }

  if (cmd === "analytics") {
    const { opts } = parseFlags(argv.slice(1));
    console.log(JSON.stringify(await executeTool("pinterest_get_user_analytics", opts), null, 2));
    return;
  }

  if (cmd === "boards") {
    const { opts } = parseFlags(argv.slice(1));
    console.log(JSON.stringify(await executeTool("pinterest_list_boards", opts), null, 2));
    return;
  }

  if (cmd === "create-board") {
    const { positional, opts } = parseFlags(argv.slice(1));
    opts.name = opts.name || positional.join(" ").trim();
    console.log(JSON.stringify(await executeTool("pinterest_create_board", opts), null, 2));
    return;
  }

  if (cmd === "pins") {
    const { opts } = parseFlags(argv.slice(1));
    console.log(JSON.stringify(await executeTool("pinterest_list_pins", opts), null, 2));
    return;
  }

  if (cmd === "create-pin") {
    const { opts } = parseFlags(argv.slice(1));
    console.log(JSON.stringify(await executeTool("pinterest_create_pin", opts), null, 2));
    return;
  }

  if (cmd === "create-carousel") {
    const { opts } = parseFlags(argv.slice(1));
    console.log(JSON.stringify(await executeTool("pinterest_create_carousel_pin", opts), null, 2));
    return;
  }

  if (cmd === "create-video") {
    const { opts } = parseFlags(argv.slice(1));
    console.log(JSON.stringify(await executeTool("pinterest_create_video_pin", opts), null, 2));
    return;
  }

  if (cmd === "pin-analytics") {
    const { positional, opts } = parseFlags(argv.slice(1));
    opts.pin_id = opts.pin_id || positional[0];
    console.log(JSON.stringify(await executeTool("pinterest_get_pin_analytics", opts), null, 2));
    return;
  }

  if (cmd === "search") {
    const { positional, opts } = parseFlags(argv.slice(1));
    opts.query = opts.query || positional.join(" ").trim();
    console.log(JSON.stringify(await executeTool("pinterest_search_user_pins", opts), null, 2));
    return;
  }

  if (cmd === "call") {
    const toolName = argv[1];
    if (!toolName) {
      console.error("Uso: node scripts/pinterest_cli.cjs call <tool> '<json>' | --args-file <arquivo.json>");
      process.exit(1);
    }
    let rawJson = "{}";
    const fileIdx = argv.indexOf("--args-file");
    if (fileIdx !== -1 && argv[fileIdx + 1]) {
      rawJson = fs.readFileSync(argv[fileIdx + 1], "utf8").replace(/^\uFEFF/, "");
    } else if (argv[2]) {
      rawJson = argv[2];
    }
    const parsedArgs = JSON.parse(rawJson);
    console.log(JSON.stringify(await executeTool(toolName, parsedArgs), null, 2));
    return;
  }

  console.error(`Comando desconhecido: ${cmd}`);
  printUsage();
  process.exit(1);
}

main().catch((err) => {
  console.error("ERRO:", err?.message || err);
  process.exit(1);
});
