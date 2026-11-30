use serde::Serialize;
use std::collections::HashMap;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::Mutex;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthCallbackPayload {
    pub code: Option<String>,
    pub access_token: Option<String>,
    pub refresh_token: Option<String>,
    pub error: Option<String>,
    pub error_description: Option<String>,
}

pub struct LoopbackState {
    pub active_shutdown: Mutex<Option<tokio::sync::oneshot::Sender<()>>>,
}

impl Default for LoopbackState {
    fn default() -> Self {
        Self {
            active_shutdown: Mutex::new(None),
        }
    }
}

fn url_decode(input: &str) -> String {
    let mut out = Vec::with_capacity(input.len());
    let bytes = input.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex_str) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex_str, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn parse_query_params(query: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for pair in query.split('&') {
        if pair.is_empty() {
            continue;
        }
        let mut parts = pair.splitn(2, '=');
        let key = url_decode(parts.next().unwrap_or(""));
        let val = url_decode(parts.next().unwrap_or(""));
        if !key.is_empty() {
            map.insert(key, val);
        }
    }
    map
}

const CALLBACK_HTML: &str = r#"<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Accio RP Launcher — Autenticação</title>
<style>
  body { margin: 0; background: #090e17; color: #ece7da; font-family: 'Segoe UI', system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; }
  .card { position: relative; max-width: 460px; padding: 32px; background: #0a0f19; border: 1px solid rgba(201,176,122,0.4); box-shadow: 0 24px 60px rgba(0,0,0,0.65); text-align: center; }
  .card::before { content: ""; position: absolute; inset: 6px; border: 1px solid rgba(201,176,122,0.16); pointer-events: none; }
  .eyebrow { font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase; color: #c9b07a; margin-bottom: 10px; }
  h1 { margin: 0 0 12px; font-size: 22px; color: #ead6a6; font-weight: 600; }
  p { margin: 0; font-size: 14px; line-height: 1.6; color: #b6bbc5; }
</style>
</head>
<body>
  <div class="card">
    <div class="eyebrow">Accio RP Launcher</div>
    <h1 id="title">Autenticação concluída</h1>
    <p id="msg">Sua conta Discord foi vinculada ao Launcher. Você já pode fechar esta guia e retornar ao aplicativo.</p>
  </div>
  <script>
    (function () {
      var hash = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
      if (hash) {
        fetch('/callback/hash', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: hash
        }).catch(function () {});
        if (window.history && window.history.replaceState) {
          window.history.replaceState({}, document.title, '/callback');
        }
      }
    })();
  </script>
</body>
</html>
"#;

pub async fn start_oauth_loopback(
    app: AppHandle,
    state: Arc<LoopbackState>,
) -> Result<String, String> {
    if let Some(prev_tx) = state.active_shutdown.lock().await.take() {
        let _ = prev_tx.send(());
    }

    let mut listener_opt = None;
    for port in 47832u16..=47840u16 {
        if let Ok(l) = TcpListener::bind(("127.0.0.1", port)).await {
            listener_opt = Some(l);
            break;
        }
    }
    let listener = match listener_opt {
        Some(l) => l,
        None => TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|e| format!("Falha ao abrir porta local OAuth: {e}"))?,
    };

    let port = listener
        .local_addr()
        .map_err(|e| format!("Falha ao ler porta OAuth: {e}"))?
        .port();
    let redirect_url = format!("http://127.0.0.1:{port}/callback");

    let (shutdown_tx, mut shutdown_rx) = tokio::sync::oneshot::channel::<()>();
    *state.active_shutdown.lock().await = Some(shutdown_tx);

    tokio::spawn(async move {
        let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(180);
        loop {
            tokio::select! {
                _ = &mut shutdown_rx => break,
                _ = tokio::time::sleep_until(deadline) => break,
                accepted = listener.accept() => {
                    let Ok((mut stream, _)) = accepted else { break; };
                    let mut buf = vec![0u8; 8192];
                    let Ok(n) = stream.read(&mut buf).await else { continue; };
                    if n == 0 { continue; }

                    let req = String::from_utf8_lossy(&buf[..n]).to_string();
                    let first_line = req.lines().next().unwrap_or("");
                    let mut parts = first_line.split_whitespace();
                    let method = parts.next().unwrap_or("");
                    let target = parts.next().unwrap_or("/");

                    if method == "POST" && target.starts_with("/callback/hash") {
                        let body = req.split("\r\n\r\n").nth(1).unwrap_or("");
                        let params = parse_query_params(body.trim());
                        let payload = OAuthCallbackPayload {
                            code: params.get("code").cloned(),
                            access_token: params.get("access_token").cloned(),
                            refresh_token: params.get("refresh_token").cloned(),
                            error: params.get("error").cloned(),
                            error_description: params.get("error_description").cloned(),
                        };
                        let _ = app.emit("accio-oauth-callback", payload);
                        let resp = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
                        let _ = stream.write_all(resp.as_bytes()).await;
                        break;
                    }

                    if target.starts_with("/callback") {
                        let query = target.splitn(2, '?').nth(1).unwrap_or("");
                        let params = parse_query_params(query);
                        let has_query_auth = params.contains_key("code") || params.contains_key("error");

                        let html = CALLBACK_HTML;
                        let resp = format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                            html.len(),
                            html
                        );
                        let _ = stream.write_all(resp.as_bytes()).await;
                        let _ = stream.flush().await;

                        if has_query_auth {
                            let payload = OAuthCallbackPayload {
                                code: params.get("code").cloned(),
                                access_token: None,
                                refresh_token: None,
                                error: params.get("error").cloned(),
                                error_description: params.get("error_description").cloned(),
                            };
                            let _ = app.emit("accio-oauth-callback", payload);
                            break;
                        }
                    } else {
                        let resp = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                        let _ = stream.write_all(resp.as_bytes()).await;
                    }
                }
            }
        }
    });

    Ok(redirect_url)
}

