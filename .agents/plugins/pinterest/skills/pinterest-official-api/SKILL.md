---
name: pinterest-official-api
description: Use this skill when the user wants to publish Pins (image, local base64, carousel, or MP4 video), manage boards/sections, search pins, or pull organic/pin analytics using the Official Pinterest REST API v5 via the `pinterest` MCP server (22 tools) or `node scripts/pinterest_cli.cjs`.
---

# Pinterest Official REST API v5 (`pinterest` MCP & `scripts/pinterest_cli.cjs`)

Official integration for Pinterest API v5 (`https://api.pinterest.com/v5` + `https://api-sandbox.pinterest.com/v5`) pre-configured for **Empurrão Digital** (App ID `1647393`) with AES-256-GCM encrypted token storage.

## Capabilities (22 Tools)
- **Auth & Profile**: `pinterest_auth_status`, `pinterest_get_user_account`
- **Boards & Sections**: `pinterest_list_boards`, `pinterest_get_board`, `pinterest_create_board`, `pinterest_update_board`, `pinterest_delete_board`, `pinterest_list_board_sections`, `pinterest_create_board_section`, `pinterest_list_board_pins`
- **Pins & Media**: `pinterest_list_pins`, `pinterest_get_pin`, `pinterest_create_pin` (public URL or local file base64), `pinterest_create_carousel_pin`, `pinterest_create_video_pin` (MP4 register -> S3 upload -> poll -> publish), `pinterest_update_pin`, `pinterest_delete_pin`, `pinterest_search_user_pins`
- **Analytics & Raw**: `pinterest_get_user_analytics`, `pinterest_get_top_pins_analytics`, `pinterest_get_pin_analytics`, `pinterest_raw_request`

## CLI Quick Reference
- Check status & live connectivity: `node scripts/pinterest_cli.cjs status`
- Save token securely (AES-256-GCM): `node scripts/pinterest_cli.cjs save-token --token <TOKEN> [--env production|sandbox]`
- OAuth 2.0 setup (after Trial/Standard approval unlocks App Secret): `node scripts/pinterest_cli.cjs auth-setup --app-id 1647393 --app-secret <APP_SECRET>`
- Refresh OAuth token: `node scripts/pinterest_cli.cjs refresh`
- Profile & Boards: `node scripts/pinterest_cli.cjs profile` | `node scripts/pinterest_cli.cjs boards`
- Publish Image Pin: `node scripts/pinterest_cli.cjs create-pin --board-id <BOARD_ID> --title "<Título>" --desc "<Descrição>" --image <arquivo.png> --link <URL>`
- Publish Carousel Pin: `node scripts/pinterest_cli.cjs create-carousel --board-id <BOARD_ID> --title "<Título>" --images a.png,b.png --link <URL>`
- Publish Video Pin: `node scripts/pinterest_cli.cjs create-video --board-id <BOARD_ID> --title "<Título>" --video reel.mp4`
- Analytics: `node scripts/pinterest_cli.cjs analytics` | `node scripts/pinterest_cli.cjs pin-analytics --pin-id <PIN_ID>`

## Access Tier Notes
- **Acesso trial pendente**: Sandbox API (`api-sandbox.pinterest.com/v5`) returns `code: 3` until Pinterest activates Trial Access. Meanwhile, **Produção limitada** tokens (`boards:read`, `pins:read`, `user_accounts:read`) can read live production data (`api.pinterest.com/v5`).
- **Trial / Standard Access**: Unlocks **App Secret**, full OAuth 2.0 (`http://localhost:8790/callback`), and public write endpoints (`boards:write`, `pins:write`).
