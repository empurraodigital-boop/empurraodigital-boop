<!-- PINTEREST-REMOTE-CLOUD-CLI-START -->
> [!TIP]
> **PINTEREST OFFICIAL REST API v5 (`pinterest` MCP · 22 TOOLS + `scripts/pinterest_cli.cjs`) — LOCAL & CLOUD**:
> Integração oficial REST v5 (`api.pinterest.com/v5` + `api-sandbox.pinterest.com/v5`) pré-configurada com App **Empurrão Digital** (`1647393`) e sessão `AES-256-GCM`:
> - **No PC Local (MCP Nativo):** use diretamente `pinterest_auth_status`, `pinterest_get_user_account`, `pinterest_list_boards`, `pinterest_create_board`, `pinterest_create_pin`, `pinterest_create_carousel_pin`, `pinterest_create_video_pin`, `pinterest_list_pins`, `pinterest_get_user_analytics`, `pinterest_get_top_pins_analytics` e `pinterest_get_pin_analytics`.
> - **Na Nuvem (`Remote Agents`) ou Terminal:** execute `node scripts/pinterest_cli.cjs status` | `node scripts/pinterest_cli.cjs profile` | `node scripts/pinterest_cli.cjs boards` | `node scripts/pinterest_cli.cjs create-pin --board-id <ID> --title "<titulo>" --image <arquivo.png> --link <url>` | `node scripts/pinterest_cli.cjs tools`.
> - **Salvar token ou OAuth:** `node scripts/pinterest_cli.cjs save-token --token <TOKEN> [--env production|sandbox]` ou (após aprovação Trial/Standard) `node scripts/pinterest_cli.cjs auth-setup --app-id 1647393 --app-secret <APP_SECRET>`.
<!-- PINTEREST-REMOTE-CLOUD-CLI-END -->
