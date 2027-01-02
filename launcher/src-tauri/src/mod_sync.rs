use crate::config::LauncherSettings;
use crate::game_detect::{
    documents_hl_mods_dir, is_game_or_arcanemp_running, local_hl_library_json_path,
    mafia_hub_server_cache_dir,
};
use crate::manifest::{
    sort_curseforge_by_priority, sort_custom_paks_by_priority, CurseforgeModSpec, LauncherManifest,
};
use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModSyncItemStatus {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub version_label: String,
    pub installed_on_disk: bool,
    pub registered_in_library: bool,
    pub hash_verified: bool,
    pub status: String, // "synced" | "needs_register" | "missing" | "outdated"
    pub detail: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncInspectionReport {
    pub ready_to_play: bool,
    pub needs_sync_count: usize,
    pub missing_runtime_count: usize,
    pub mods: Vec<ModSyncItemStatus>,
    pub runtime_files: Vec<ModSyncItemStatus>,
    pub resource_count: usize,
    pub server_version: String,
    pub conflicts: Vec<String>,
}

/// Detecta sobreposicoes de grupo exclusivo ou multiplas entradas no mesmo grupo
/// (ex.: hair, body, face, idle, posture) sem interromper a sincronizacao.
pub fn detect_mod_group_conflicts(manifest: &LauncherManifest) -> Vec<String> {
    struct GroupEntry {
        id: String,
        name: String,
        priority: u32,
        policy: String,
    }

    let mut groups: BTreeMap<String, Vec<GroupEntry>> = BTreeMap::new();

    for cf in sort_curseforge_by_priority(&manifest.curseforge_mods) {
        let group = cf.group.trim().to_ascii_lowercase();
        if group.is_empty() {
            continue;
        }
        let policy = if cf.conflict_policy.trim().is_empty() {
            "last_wins".to_string()
        } else {
            cf.conflict_policy.trim().to_ascii_lowercase()
        };
        groups.entry(group).or_default().push(GroupEntry {
            id: format!("cf:{}", cf.mod_id),
            name: cf.name,
            priority: cf.priority,
            policy,
        });
    }

    for pak in sort_custom_paks_by_priority(&manifest.custom_paks) {
        let group = pak.group.trim().to_ascii_lowercase();
        if group.is_empty() {
            continue;
        }
        let policy = if pak.conflict_policy.trim().is_empty() {
            "last_wins".to_string()
        } else {
            pak.conflict_policy.trim().to_ascii_lowercase()
        };
        groups.entry(group).or_default().push(GroupEntry {
            id: format!("pak:{}", pak.filename),
            name: pak.filename,
            priority: pak.priority,
            policy,
        });
    }

    let mut warnings = Vec::new();
    for (group, mut entries) in groups {
        if entries.len() <= 1 {
            continue;
        }
        entries.sort_by(|a, b| a.priority.cmp(&b.priority).then_with(|| a.id.cmp(&b.id)));
        let has_exclusive = entries.iter().any(|e| e.policy == "exclusive");
        let pinned_count = entries.iter().filter(|e| e.policy == "pinned").count();
        let kind = if has_exclusive {
            "exclusive"
        } else if pinned_count > 1 {
            "pinned"
        } else {
            "overlap"
        };
        let detail = entries
            .iter()
            .map(|e| format!("{} (p={}, {}, {})", e.id, e.priority, e.policy, e.name))
            .collect::<Vec<_>>()
            .join(", ");
        warnings.push(format!(
            "[CONFLICT][{kind}] group={group} count={} items=[{detail}]",
            entries.len()
        ));
    }

    warnings
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncProgressEvent {
    pub item_id: String,
    pub item_name: String,
    pub stage: String,
    pub percent: f64,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub message: String,
}

pub fn sha256_file_hex(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| format!("Falha ao ler arquivo {}: {e}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(|e| format!("Erro lendo {}: {e}", path.display()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

fn read_library_json(path: &Path) -> serde_json::Value {
    if let Ok(raw) = fs::read_to_string(path) {
        let clean = raw.trim_start_matches('\u{FEFF}');
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(clean) {
            return val;
        }
    }
    serde_json::json!({ "installedMods": [] })
}

fn is_mod_registered_in_library(library: &serde_json::Value, mod_id: &str, folder_name: &str) -> bool {
    let Some(arr) = library.get("installedMods").and_then(|v| v.as_array()) else {
        return false;
    };
    let expected_disk = format!("87986/{folder_name}");
    arr.iter().any(|entry| {
        let id_match = entry
            .get("details")
            .and_then(|d| d.get("iD"))
            .and_then(|v| v.as_i64())
            .map(|n| n.to_string() == mod_id)
            .unwrap_or(false);
        let enabled = entry.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
        let status_ok = entry
            .get("status")
            .and_then(|v| v.as_str())
            .map(|s| !s.eq_ignore_ascii_case("Invalid"))
            .unwrap_or(true);
        let path_ok = entry
            .get("pathOnDisk")
            .and_then(|v| v.as_str())
            .map(|p| p.eq_ignore_ascii_case(&expected_disk) || p.starts_with(&format!("87986/{mod_id}_")))
            .unwrap_or(false);
        id_match && enabled && status_ok && path_ok
    })
}

fn entry_mod_id(entry: &serde_json::Value) -> Option<String> {
    entry
        .get("details")
        .and_then(|d| d.get("iD"))
        .and_then(|v| {
            v.as_i64()
                .map(|n| n.to_string())
                .or_else(|| v.as_str().map(|s| s.trim().to_string()))
        })
}

fn entry_is_invalid(entry: &serde_json::Value) -> bool {
    entry
        .get("status")
        .and_then(|v| v.as_str())
        .map(|s| s.eq_ignore_ascii_case("Invalid"))
        .unwrap_or(false)
}

fn reorder_installed_mods(
    arr: &mut Vec<serde_json::Value>,
    required_mods_in_priority_order: &[CurseforgeModSpec],
) {
    if required_mods_in_priority_order.is_empty() {
        return;
    }
    let mut rank_by_mod_id: BTreeMap<String, usize> = BTreeMap::new();
    for (idx, m) in required_mods_in_priority_order.iter().enumerate() {
        let id = m.mod_id.trim();
        if !id.is_empty() {
            rank_by_mod_id.entry(id.to_string()).or_insert(idx);
        }
    }

    let mut ranked: Vec<(usize, usize, serde_json::Value)> = Vec::new();
    let mut others: Vec<serde_json::Value> = Vec::new();
    let mut invalid: Vec<serde_json::Value> = Vec::new();

    for (orig_idx, entry) in arr.drain(..).enumerate() {
        if entry_is_invalid(&entry) {
            invalid.push(entry);
            continue;
        }
        if let Some(mod_id) = entry_mod_id(&entry) {
            if let Some(&rank) = rank_by_mod_id.get(&mod_id) {
                ranked.push((rank, orig_idx, entry));
                continue;
            }
        }
        others.push(entry);
    }

    ranked.sort_by_key(|(rank, orig_idx, _)| (*rank, *orig_idx));
    arr.extend(ranked.into_iter().map(|(_, _, entry)| entry));
    arr.extend(others);
    arr.extend(invalid);
}

fn apply_mod_registration_to_library(
    root: &mut serde_json::Value,
    mod_spec: &CurseforgeModSpec,
    required_mods: &[CurseforgeModSpec],
) {
    if !root.is_object() {
        *root = serde_json::json!({ "installedMods": [] });
    }
    if root.get("installedMods").and_then(|v| v.as_array()).is_none() {
        root["installedMods"] = serde_json::json!([]);
    }

    let mod_id_num: i64 = mod_spec.mod_id.parse().unwrap_or(0);
    let file_id_num: i64 = mod_spec.file_id.parse().unwrap_or(0);
    let disk_rel = format!("87986/{}", mod_spec.folder_name);

    let new_entry = serde_json::json!({
        "dateInstalled": "2026.11.30-00.00.00",
        "dateUpdated": "2026.11.30-00.00.00",
        "status": "Normal",
        "pathOnDisk": disk_rel,
        "enabled": true,
        "latestUpdatedFile": file_id_num,
        "details": {
            "iD": mod_id_num,
            "gameId": 87986,
            "name": mod_spec.name,
            "slug": if mod_spec.slug.is_empty() { mod_spec.plugin_name.to_lowercase() } else { mod_spec.slug.clone() },
            "status": "Approved",
            "mainFileId": file_id_num
        },
        "installedFile": {
            "iD": file_id_num,
            "gameId": 87986,
            "modId": mod_id_num,
            "isAvailable": true,
            "displayName": format!("{}.zip", mod_spec.folder_name),
            "filename": format!("{}.zip", mod_spec.folder_name)
        },
        "dynamicContent": false
    });

    if let Some(arr) = root.get_mut("installedMods").and_then(|v| v.as_array_mut()) {
        if let Some(existing) = arr.iter_mut().find(|entry| {
            entry
                .get("details")
                .and_then(|d| d.get("iD"))
                .and_then(|v| v.as_i64())
                == Some(mod_id_num)
        }) {
            existing["enabled"] = serde_json::json!(true);
            existing["status"] = serde_json::json!("Normal");
            existing["pathOnDisk"] = serde_json::json!(disk_rel);
            existing["latestUpdatedFile"] = serde_json::json!(file_id_num);
            // Fix CF Error 25 (14m): manter details.mainFileId e installedFile sincronizados com pathOnDisk
            if let Some(details) = existing.get_mut("details").and_then(|v| v.as_object_mut()) {
                details.insert("mainFileId".to_string(), serde_json::json!(file_id_num));
            }
            if let Some(installed) = existing.get_mut("installedFile").and_then(|v| v.as_object_mut()) {
                installed.insert("iD".to_string(), serde_json::json!(file_id_num));
                installed.insert("gameId".to_string(), serde_json::json!(87986));
                installed.insert("modId".to_string(), serde_json::json!(mod_id_num));
                installed.insert("isAvailable".to_string(), serde_json::json!(true));
                installed.insert("displayName".to_string(), serde_json::json!(format!("{}.zip", mod_spec.folder_name)));
                installed.insert("filename".to_string(), serde_json::json!(format!("{}.zip", mod_spec.folder_name)));
            } else {
                existing["installedFile"] = serde_json::json!({
                    "iD": file_id_num,
                    "gameId": 87986,
                    "modId": mod_id_num,
                    "isAvailable": true,
                    "displayName": format!("{}.zip", mod_spec.folder_name),
                    "filename": format!("{}.zip", mod_spec.folder_name)
                });
            }
        } else {
            arr.push(new_entry);
        }

        if !required_mods.is_empty() {
            let ordered = sort_curseforge_by_priority(required_mods);
            reorder_installed_mods(arr, &ordered);
        }
    }
}

pub fn register_mod_in_library_ordered(
    mod_spec: &CurseforgeModSpec,
    required_mods: &[CurseforgeModSpec],
) -> Result<(), String> {
    let library_path = local_hl_library_json_path();
    if let Some(parent) = library_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar pasta UserData/87986: {e}"))?;
    }

    if library_path.exists() {
        let backup = library_path.with_extension("json.accio.bak");
        let _ = fs::copy(&library_path, &backup);
    }

    let mut root = read_library_json(&library_path);
    apply_mod_registration_to_library(&mut root, mod_spec, required_mods);

    let json_text = serde_json::to_string(&root).map_err(|e| format!("Falha ao serializar library.json: {e}"))?;
    // Preserva BOM UTF-8 esperado pela Unreal Engine / CurseForge SDK no Windows
    let mut bytes = Vec::with_capacity(3 + json_text.len());
    bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
    bytes.extend_from_slice(json_text.as_bytes());
    fs::write(&library_path, bytes).map_err(|e| format!("Falha ao gravar library.json: {e}"))
}

#[allow(dead_code)]
pub fn register_mod_in_library(mod_spec: &CurseforgeModSpec) -> Result<(), String> {
    let fallback_mods = crate::manifest::parse_fallback_manifest()
        .map(|m| m.curseforge_mods)
        .unwrap_or_default();
    register_mod_in_library_ordered(mod_spec, &fallback_mods)
}

pub fn inspect_sync_state(manifest: &LauncherManifest, settings: &LauncherSettings) -> SyncInspectionReport {
    let docs_mods = documents_hl_mods_dir();
    let library_path = local_hl_library_json_path();
    let library = read_library_json(&library_path);
    let client_dir = PathBuf::from(&settings.arcanemp_client_dir);

    let ordered_cf = sort_curseforge_by_priority(&manifest.curseforge_mods);
    let ordered_paks = sort_custom_paks_by_priority(&manifest.custom_paks);
    let conflicts = detect_mod_group_conflicts(manifest);
    if !conflicts.is_empty() {
        use std::sync::{Mutex, OnceLock};
        static LAST_CONFLICTS: OnceLock<Mutex<String>> = OnceLock::new();
        let sig = conflicts.join("|");
        let lock = LAST_CONFLICTS.get_or_init(|| Mutex::new(String::new()));
        let mut should_log = true;
        if let Ok(mut guard) = lock.lock() {
            if *guard == sig {
                should_log = false;
            } else {
                *guard = sig;
            }
        }
        if should_log {
            for warning in &conflicts {
                crate::logger::warn("SYNC", warning);
            }
        }
    }

    let mut mods = Vec::new();
    let mut needs_sync_count = 0usize;

    for cf in &ordered_cf {
        let mod_folder = docs_mods.join(&cf.folder_name);
        let required_file = mod_folder.join(&cf.required_file);
        let on_disk = required_file.exists();
        let registered = is_mod_registered_in_library(&library, &cf.mod_id, &cf.folder_name);

        let (status, detail) = if on_disk && registered {
            ("synced".to_string(), format!("Instalado e habilitado em {}", cf.folder_name))
        } else if on_disk && !registered {
            needs_sync_count += 1;
            (
                "needs_register".to_string(),
                "Arquivos encontrados no disco, aguardando registro no library.json do Hogwarts Legacy.".to_string(),
            )
        } else {
            needs_sync_count += 1;
            (
                "missing".to_string(),
                format!("Ausente em Documents\\Hogwarts Legacy\\Mods\\87986\\{}", cf.folder_name),
            )
        };

        mods.push(ModSyncItemStatus {
            id: format!("cf:{}", cf.mod_id),
            kind: "curseforge".to_string(),
            name: cf.name.clone(),
            version_label: format!("#{} · arquivo {}", cf.mod_id, cf.file_id),
            installed_on_disk: on_disk,
            registered_in_library: registered,
            hash_verified: on_disk,
            status,
            detail,
            size_bytes: cf.size,
        });
    }

    for pak in &ordered_paks {
        let pak_path = client_dir.join("files").join("paks").join(&pak.filename);
        let exists = pak_path.exists();
        let hash_ok = if !exists {
            false
        } else if pak.sha256.trim().is_empty() {
            true
        } else {
            sha256_file_hex(&pak_path)
                .map(|h| h.eq_ignore_ascii_case(pak.sha256.trim()))
                .unwrap_or(false)
        };

        let status = if exists && hash_ok {
            "synced".to_string()
        } else if exists {
            needs_sync_count += 1;
            "outdated".to_string()
        } else {
            needs_sync_count += 1;
            "missing".to_string()
        };

        mods.push(ModSyncItemStatus {
            id: format!("pak:{}", pak.filename),
            kind: "custom_pak".to_string(),
            name: pak.filename.clone(),
            version_label: "Custom Pak".to_string(),
            installed_on_disk: exists,
            registered_in_library: exists,
            hash_verified: hash_ok,
            detail: if status == "synced" {
                "Sincronizado em client/files/paks".to_string()
            } else {
                "Pacote customizado pendente de download".to_string()
            },
            status,
            size_bytes: pak.size,
        });
    }

    let mut runtime_files = Vec::new();
    let mut missing_runtime_count = 0usize;
    for rf in &manifest.client_runtime.required_files {
        let target = client_dir.join(&rf.path);
        let exists = target.exists();
        let hash_ok = if !exists {
            false
        } else if rf.sha256.trim().is_empty() {
            true
        } else {
            sha256_file_hex(&target)
                .map(|h| h.eq_ignore_ascii_case(rf.sha256.trim()))
                .unwrap_or(false)
        };

        let status = if exists && hash_ok {
            "synced".to_string()
        } else if exists {
            missing_runtime_count += 1;
            "outdated".to_string()
        } else {
            missing_runtime_count += 1;
            "missing".to_string()
        };

        runtime_files.push(ModSyncItemStatus {
            id: format!("runtime:{}", rf.path),
            kind: "runtime".to_string(),
            name: rf.path.clone(),
            version_label: format!("ArcaneMP {}", manifest.client_runtime.arcanemp_version),
            installed_on_disk: exists,
            registered_in_library: exists,
            hash_verified: hash_ok,
            detail: if status == "synced" {
                "Integro".to_string()
            } else {
                format!("Pendente em {}", target.display())
            },
            status,
            size_bytes: rf.size,
        });
    }

    SyncInspectionReport {
        ready_to_play: needs_sync_count == 0 && missing_runtime_count == 0,
        needs_sync_count,
        missing_runtime_count,
        mods,
        runtime_files,
        resource_count: manifest.resources.count.max(manifest.resources.items.len()),
        server_version: manifest.resources.server_version.clone(),
        conflicts,
    }
}

fn emit_progress(app: &AppHandle, event: SyncProgressEvent) {
    let _ = app.emit("accio-sync-progress", event);
}

async fn download_to_temp_once(
    app: &AppHandle,
    item_id: &str,
    item_name: &str,
    url: &str,
    dest_tmp: &Path,
) -> Result<(), String> {
    if let Some(parent) = dest_tmp.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao preparar pasta temporaria: {e}"))?;
    }
    let _ = fs::remove_file(dest_tmp);

    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(15))
        .read_timeout(std::time::Duration::from_secs(45))
        .user_agent(format!("AccioRPLauncher/{}", crate::manifest::LAUNCHER_DISPLAY_VERSION))
        .build()
        .map_err(|e| format!("Falha ao criar cliente HTTP: {e}"))?;

    crate::logger::info("SYNC", &format!("Iniciando download [{item_id}] de {url}"));
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| {
            let msg = format!("Falha ao conectar em {url}: {e}");
            crate::logger::error("SYNC", &msg);
            msg
        })?;

    if !resp.status().is_success() {
        let msg = format!("Download falhou (HTTP {}) em {url}", resp.status().as_u16());
        crate::logger::error("SYNC", &msg);
        return Err(msg);
    }

    let total = resp.content_length().unwrap_or(0);
    let mut file = File::create(dest_tmp).map_err(|e| format!("Falha ao criar arquivo temporario: {e}"))?;
    let mut stream = resp.bytes_stream();
    let mut downloaded = 0u64;
    let mut last_pct = -1.0_f64;

    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| {
            let msg = format!("Erro durante download ({downloaded}/{total} bytes): {e}");
            crate::logger::error("SYNC", &msg);
            msg
        })?;
        file.write_all(&bytes).map_err(|e| format!("Erro ao gravar download: {e}"))?;
        downloaded += bytes.len() as u64;
        let pct = if total > 0 {
            (downloaded as f64 / total as f64) * 100.0
        } else {
            0.0
        };
        if (pct - last_pct).abs() >= 1.5 || downloaded == total {
            last_pct = pct;
            emit_progress(
                app,
                SyncProgressEvent {
                    item_id: item_id.to_string(),
                    item_name: item_name.to_string(),
                    stage: "downloading".to_string(),
                    percent: pct.min(100.0),
                    downloaded_bytes: downloaded,
                    total_bytes: total,
                    message: format!("Baixando {item_name}..."),
                },
            );
        }
    }
    file.flush().map_err(|e| format!("Erro ao finalizar arquivo: {e}"))?;
    drop(file);

    if total > 0 && downloaded != total {
        let _ = fs::remove_file(dest_tmp);
        let msg = format!("Download incompleto ({downloaded} de {total} bytes) em {url}");
        crate::logger::error("SYNC", &msg);
        return Err(msg);
    }

    crate::logger::info("SYNC", &format!("Download concluido [{item_id}]: {downloaded} bytes"));
    Ok(())
}

async fn download_to_temp(
    app: &AppHandle,
    item_id: &str,
    item_name: &str,
    url: &str,
    dest_tmp: &Path,
) -> Result<(), String> {
    let mut last_err = String::new();
    for attempt in 1..=3 {
        match download_to_temp_once(app, item_id, item_name, url, dest_tmp).await {
            Ok(()) => return Ok(()),
            Err(err) => {
                last_err = err;
                if attempt < 3 {
                    crate::logger::warn(
                        "SYNC",
                        &format!("Tentativa {attempt}/3 falhou para [{item_id}]; tentando novamente..."),
                    );
                    tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                }
            }
        }
    }
    Err(last_err)
}

fn extract_zip_safely(zip_path: &Path, dest_dir: &Path, required_file: Option<&str>) -> Result<(), String> {
    let file = File::open(zip_path).map_err(|e| format!("Erro ao abrir arquivo ZIP: {e}"))?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("ZIP invalido: {e}"))?;

    // Detecta se o ZIP empacota tudo dentro de uma unica subpasta (ex.: 1520949_9012969/Sil_LondonDungeon.uplugin)
    let mut strip_prefix: Option<String> = None;
    if let Some(req) = required_file {
        for idx in 0..archive.len() {
            if let Ok(entry) = archive.by_index(idx) {
                let name = entry.name().replace('\\', "/");
                if name.ends_with(&format!("/{req}")) {
                    if let Some(first) = name.split('/').next() {
                        strip_prefix = Some(format!("{first}/"));
                    }
                    break;
                }
            }
        }
    }

    fs::create_dir_all(dest_dir).map_err(|e| format!("Erro ao criar pasta destino: {e}"))?;

    for idx in 0..archive.len() {
        let mut entry = archive.by_index(idx).map_err(|e| format!("Erro lendo ZIP: {e}"))?;
        let raw_name = entry.name().replace('\\', "/");
        let rel = match &strip_prefix {
            Some(prefix) if raw_name.starts_with(prefix) => &raw_name[prefix.len()..],
            _ => raw_name.as_str(),
        };
        if rel.is_empty() {
            continue;
        }
        let rel_path = Path::new(rel);
        if rel_path.components().any(|c| matches!(c, std::path::Component::ParentDir | std::path::Component::RootDir)) {
            return Err(format!("Entrada insegura detectada no ZIP: {raw_name}"));
        }
        let out_path = dest_dir.join(rel_path);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| format!("Erro criando diretorio {}: {e}", out_path.display()))?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| format!("Erro criando pasta {}: {e}", parent.display()))?;
            }
            let mut outfile = File::create(&out_path).map_err(|e| format!("Erro criando arquivo {}: {e}", out_path.display()))?;
            std::io::copy(&mut entry, &mut outfile).map_err(|e| format!("Erro extraindo {}: {e}", out_path.display()))?;
        }
    }

    Ok(())
}

/// Remove pastas antigas/órfãs `<modId>_<oldFileId>` que divergem do `folder_name`
/// exigido pelo manifesto (evita CF Error 25 / FailedDeletingOutputDirectory).
pub fn cleanup_stale_mod_dirs(
    docs_mods: &Path,
    curseforge_mods: &[CurseforgeModSpec],
) -> Result<Vec<String>, String> {
    if !docs_mods.exists() {
        return Ok(Vec::new());
    }
    let mut removed = Vec::new();
    let entries = fs::read_dir(docs_mods)
        .map_err(|e| format!("Falha ao listar pasta de mods {}: {e}", docs_mods.display()))?;

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let dir_name = match entry.file_name().into_string() {
            Ok(s) => s,
            Err(_) => continue,
        };
        for cf in curseforge_mods {
            let prefix = format!("{}_", cf.mod_id.trim());
            if !cf.mod_id.trim().is_empty()
                && dir_name.starts_with(&prefix)
                && dir_name != cf.folder_name
            {
                let suffix = &dir_name[prefix.len()..];
                if !suffix.is_empty() && suffix.chars().all(|c| c.is_ascii_digit()) {
                    fs::remove_dir_all(&path).map_err(|e| {
                        format!(
                            "Falha ao remover pasta antiga de mod {} ({}): {e}",
                            dir_name,
                            cf.name
                        )
                    })?;
                    removed.push(dir_name);
                    break;
                }
            }
        }
    }
    Ok(removed)
}

pub async fn sync_all_required(
    app: &AppHandle,
    manifest: &LauncherManifest,
    settings: &LauncherSettings,
) -> Result<SyncInspectionReport, String> {
    if is_game_or_arcanemp_running() {
        return Err("Feche o Hogwarts Legacy / ArcaneMP antes de sincronizar mods ou arquivos do cliente.".to_string());
    }

    let tmp_root = crate::config::app_data_dir().join("tmp");
    fs::create_dir_all(&tmp_root).map_err(|e| format!("Falha ao criar pasta temporaria: {e}"))?;

    let initial = inspect_sync_state(manifest, settings);
    let client_dir = PathBuf::from(&settings.arcanemp_client_dir);
    crate::logger::info(
        "SYNC",
        &format!(
            "Sincronia iniciada (clientDir={}, missingRuntime={}, pendingMods={}, archiveUrl={})",
            client_dir.display(),
            initial.missing_runtime_count,
            initial.needs_sync_count,
            manifest.client_runtime.archive_url
        ),
    );

    // 1. Sincronizar runtime do cliente ArcaneMP se estiver faltando/desatualizado
    if initial.missing_runtime_count > 0 && manifest.client_runtime.archive_url.trim().is_empty() {
        let msg = "clientRuntime.archiveUrl vazio no manifesto; nao foi possivel baixar o cliente ArcaneMP.".to_string();
        crate::logger::error("SYNC", &msg);
        return Err(msg);
    }
    if initial.missing_runtime_count > 0 && !manifest.client_runtime.archive_url.trim().is_empty() {
        let tmp_zip = tmp_root.join("arcanemp-runtime.zip");
        download_to_temp(
            app,
            "runtime",
            "ArcaneMP Client Runtime",
            &manifest.client_runtime.archive_url,
            &tmp_zip,
        )
        .await?;

        if !manifest.client_runtime.archive_sha256.trim().is_empty() {
            let actual = sha256_file_hex(&tmp_zip)?;
            let expected = manifest.client_runtime.archive_sha256.trim();
            if !actual.eq_ignore_ascii_case(expected) {
                let actual_size = fs::metadata(&tmp_zip).map(|m| m.len()).unwrap_or(0);
                let _ = fs::remove_file(&tmp_zip);
                let log_msg = format!(
                    "SHA-256 divergente do pacote do cliente ArcaneMP (url={}, size={} bytes, esperado={}, obtido={})",
                    manifest.client_runtime.archive_url, actual_size, expected, actual
                );
                crate::logger::error("SYNC", &log_msg);
                return Err(format!(
                    "Falha na verificacao SHA-256 do pacote do cliente ArcaneMP ({actual_size} bytes; esperado {}..., obtido {}...).",
                    &expected[..expected.len().min(8)],
                    &actual[..actual.len().min(8)]
                ));
            }
        }

        emit_progress(
            app,
            SyncProgressEvent {
                item_id: "runtime".to_string(),
                item_name: "ArcaneMP Client Runtime".to_string(),
                stage: "extracting".to_string(),
                percent: 92.0,
                downloaded_bytes: 0,
                total_bytes: 0,
                message: "Extraindo cliente ArcaneMP...".to_string(),
            },
        );
        extract_zip_safely(&tmp_zip, &client_dir, Some("ArcaneMPLauncher.exe"))?;
        let _ = fs::remove_file(&tmp_zip);
    }

    // 2. Sincronizar mods CurseForge (Documents/Hogwarts Legacy/Mods/87986 + library.json)
    let docs_mods = documents_hl_mods_dir();
    if let Err(clean_err) = cleanup_stale_mod_dirs(&docs_mods, &manifest.curseforge_mods) {
        return Err(format!("Limpeza de mods antigos falhou (feche o jogo e tente novamente): {clean_err}"));
    }
    let ordered_cf = sort_curseforge_by_priority(&manifest.curseforge_mods);
    for cf in &ordered_cf {
        let item_id = format!("cf:{}", cf.mod_id);
        let mod_dir = docs_mods.join(&cf.folder_name);
        let required_file = mod_dir.join(&cf.required_file);

        if !required_file.exists() {
            let tmp_zip = tmp_root.join(format!("{}.zip", cf.folder_name));
            let dl_res = if !cf.download_url.trim().is_empty() {
                download_to_temp(app, &item_id, &cf.name, &cf.download_url, &tmp_zip).await
            } else {
                Err("URL primaria nao configurada".to_string())
            };

            if let Err(primary_err) = dl_res {
                if !cf.fallback_url.trim().is_empty() {
                    download_to_temp(app, &item_id, &cf.name, &cf.fallback_url, &tmp_zip)
                        .await
                        .map_err(|fb_err| format!("Falha ao baixar {}: {primary_err} / Fallback: {fb_err}", cf.name))?;
                } else {
                    return Err(format!("Falha ao baixar {}: {primary_err}", cf.name));
                }
            }

            if !cf.sha256.trim().is_empty() {
                emit_progress(
                    app,
                    SyncProgressEvent {
                        item_id: item_id.clone(),
                        item_name: cf.name.clone(),
                        stage: "verifying".to_string(),
                        percent: 88.0,
                        downloaded_bytes: 0,
                        total_bytes: 0,
                        message: format!("Validando SHA-256 de {}...", cf.name),
                    },
                );
                let actual = sha256_file_hex(&tmp_zip)?;
                if !actual.eq_ignore_ascii_case(cf.sha256.trim()) {
                    let _ = fs::remove_file(&tmp_zip);
                    return Err(format!("Checksum SHA-256 invalido para {}", cf.name));
                }
            }

            emit_progress(
                app,
                SyncProgressEvent {
                    item_id: item_id.clone(),
                    item_name: cf.name.clone(),
                    stage: "extracting".to_string(),
                    percent: 94.0,
                    downloaded_bytes: 0,
                    total_bytes: 0,
                    message: format!("Instalando {}...", cf.name),
                },
            );
            extract_zip_safely(&tmp_zip, &mod_dir, Some(&cf.required_file))?;
            let _ = fs::remove_file(&tmp_zip);
        }

        emit_progress(
            app,
            SyncProgressEvent {
                item_id: item_id.clone(),
                item_name: cf.name.clone(),
                stage: "registering".to_string(),
                percent: 98.0,
                downloaded_bytes: 0,
                total_bytes: 0,
                message: format!("Registrando {} em library.json...", cf.name),
            },
        );
        register_mod_in_library_ordered(cf, &ordered_cf)?;
    }

    // 3. Sincronizar custom .pak/.ucas/.utoc em client/files/paks
    let ordered_paks = sort_custom_paks_by_priority(&manifest.custom_paks);
    for pak in &ordered_paks {
        let item_id = format!("pak:{}", pak.filename);
        let target_path = client_dir.join("files").join("paks").join(&pak.filename);
        let up_to_date = target_path.exists()
            && (pak.sha256.trim().is_empty()
                || sha256_file_hex(&target_path)
                    .map(|h| h.eq_ignore_ascii_case(pak.sha256.trim()))
                    .unwrap_or(false));

        if !up_to_date {
            let tmp_file = tmp_root.join(&pak.filename);
            download_to_temp(app, &item_id, &pak.filename, &pak.download_url, &tmp_file).await?;
            if !pak.sha256.trim().is_empty() {
                let actual = sha256_file_hex(&tmp_file)?;
                if !actual.eq_ignore_ascii_case(pak.sha256.trim()) {
                    let _ = fs::remove_file(&tmp_file);
                    return Err(format!("Checksum invalido para {}", pak.filename));
                }
            }
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar files/paks: {e}"))?;
            }
            fs::copy(&tmp_file, &target_path).map_err(|e| format!("Falha ao instalar {}: {e}", pak.filename))?;
            let _ = fs::remove_file(&tmp_file);
        }
    }

    emit_progress(
        app,
        SyncProgressEvent {
            item_id: "complete".to_string(),
            item_name: "Sincronia Completa".to_string(),
            stage: "done".to_string(),
            percent: 100.0,
            downloaded_bytes: 0,
            total_bytes: 0,
            message: "Todos os mods e arquivos estao sincronizados.".to_string(),
        },
    );

    Ok(inspect_sync_state(manifest, settings))
}

pub fn clear_server_resource_cache() -> Result<usize, String> {
    if is_game_or_arcanemp_running() {
        return Err("Feche o jogo antes de limpar o cache de resources.".to_string());
    }
    let cache_dir = mafia_hub_server_cache_dir();
    if !cache_dir.exists() {
        return Ok(0);
    }
    let mut removed = 0usize;
    for entry in fs::read_dir(&cache_dir).map_err(|e| format!("Erro acessando cache: {e}"))? {
        if let Ok(entry) = entry {
            let p = entry.path();
            if p.is_dir() {
                fs::remove_dir_all(&p).map_err(|e| format!("Falha ao limpar {}: {e}", p.display()))?;
                removed += 1;
            }
        }
    }
    Ok(removed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn handles_utf8_bom_and_detects_registered_mod() {
        let dir = std::env::temp_dir().join(format!("accio_lib_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let lib_file = dir.join("library.json");

        let sample = "\u{FEFF}{\"installedMods\":[{\"status\":\"Normal\",\"pathOnDisk\":\"87986/1520949_9012969\",\"enabled\":true,\"details\":{\"iD\":1520949}}]}";
        fs::write(&lib_file, sample.as_bytes()).unwrap();

        let parsed = read_library_json(&lib_file);
        assert!(is_mod_registered_in_library(&parsed, "1520949", "1520949_9012969"));
        assert!(!is_mod_registered_in_library(&parsed, "9999999", "9999999_1"));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn cleanup_stale_mod_dirs_removes_only_mismatched_version_folders() {
        let dir = std::env::temp_dir().join(format!("accio_stale_mods_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let old_dir = dir.join("1494999_7844329");
        let current_dir = dir.join("1494999_10423191");
        let other_dir = dir.join("1520949_9012969");
        fs::create_dir_all(&old_dir).unwrap();
        fs::create_dir_all(&current_dir).unwrap();
        fs::create_dir_all(&other_dir).unwrap();

        let mods = vec![CurseforgeModSpec {
            mod_id: "1494999".to_string(),
            file_id: "10423191".to_string(),
            name: "Kedavra's Mixed Hairstyles 2".to_string(),
            slug: String::new(),
            plugin_name: "KedavraMixedHairstyles2".to_string(),
            folder_name: "1494999_10423191".to_string(),
            required_file: "KedavraMixedHairstyles2.uplugin".to_string(),
            download_url: String::new(),
            fallback_url: String::new(),
            sha256: String::new(),
            size: 0,
            priority: 10,
            group: String::new(),
            conflict_policy: String::new(),
        }];

        let removed = cleanup_stale_mod_dirs(&dir, &mods).unwrap();
        assert_eq!(removed, vec!["1494999_7844329".to_string()]);
        assert!(!old_dir.exists());
        assert!(current_dir.exists());
        assert!(other_dir.exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn detect_mod_group_conflicts_reports_exclusive_and_overlap_without_panicking() {
        let mut manifest = crate::manifest::parse_fallback_manifest().expect("embedded manifest");
        manifest.curseforge_mods = vec![
            CurseforgeModSpec {
                mod_id: "10".to_string(),
                file_id: "1".to_string(),
                name: "Hair Pack A".to_string(),
                slug: String::new(),
                plugin_name: "HairA".to_string(),
                folder_name: "10_1".to_string(),
                required_file: "HairA.uplugin".to_string(),
                download_url: String::new(),
                fallback_url: String::new(),
                sha256: String::new(),
                size: 0,
                priority: 50,
                group: "hair".to_string(),
                conflict_policy: "last_wins".to_string(),
            },
            CurseforgeModSpec {
                mod_id: "20".to_string(),
                file_id: "1".to_string(),
                name: "Hair Pack B".to_string(),
                slug: String::new(),
                plugin_name: "HairB".to_string(),
                folder_name: "20_1".to_string(),
                required_file: "HairB.uplugin".to_string(),
                download_url: String::new(),
                fallback_url: String::new(),
                sha256: String::new(),
                size: 0,
                priority: 40,
                group: "HAIR".to_string(),
                conflict_policy: "last_wins".to_string(),
            },
            CurseforgeModSpec {
                mod_id: "30".to_string(),
                file_id: "1".to_string(),
                name: "Body Base".to_string(),
                slug: String::new(),
                plugin_name: "BodyBase".to_string(),
                folder_name: "30_1".to_string(),
                required_file: "BodyBase.uplugin".to_string(),
                download_url: String::new(),
                fallback_url: String::new(),
                sha256: String::new(),
                size: 0,
                priority: 20,
                group: "body".to_string(),
                conflict_policy: "exclusive".to_string(),
            },
            CurseforgeModSpec {
                mod_id: "40".to_string(),
                file_id: "1".to_string(),
                name: "Unique Face".to_string(),
                slug: String::new(),
                plugin_name: "FaceA".to_string(),
                folder_name: "40_1".to_string(),
                required_file: "FaceA.uplugin".to_string(),
                download_url: String::new(),
                fallback_url: String::new(),
                sha256: String::new(),
                size: 0,
                priority: 30,
                group: "face".to_string(),
                conflict_policy: "exclusive".to_string(),
            },
        ];
        manifest.custom_paks = vec![crate::manifest::CustomPakSpec {
            filename: "z_body_alt_P.pak".to_string(),
            download_url: String::new(),
            sha256: String::new(),
            size: 0,
            priority: 25,
            group: "body".to_string(),
            conflict_policy: "last_wins".to_string(),
        }];

        let warnings = detect_mod_group_conflicts(&manifest);
        assert_eq!(warnings.len(), 2);
        assert!(warnings[0].contains("[CONFLICT][exclusive] group=body"));
        assert!(warnings[0].contains("cf:30"));
        assert!(warnings[0].contains("pak:z_body_alt_P.pak"));
        assert!(warnings[1].contains("[CONFLICT][overlap] group=hair"));
        assert!(warnings[1].contains("cf:20"));
        assert!(warnings[1].contains("cf:10"));
    }

    #[test]
    fn detect_mod_group_conflicts_returns_empty_for_distinct_or_blank_groups() {
        let mut manifest = crate::manifest::parse_fallback_manifest().expect("embedded manifest");
        manifest.custom_paks.clear();
        for m in &mut manifest.curseforge_mods {
            m.group = String::new();
        }
        assert!(detect_mod_group_conflicts(&manifest).is_empty());
    }

    #[test]
    fn register_mod_sets_latest_updated_file_and_reorders_by_priority() {
        let mod_low_prio = CurseforgeModSpec {
            mod_id: "200".to_string(),
            file_id: "2001".to_string(),
            name: "Low Priority Mod".to_string(),
            slug: "low-prio".to_string(),
            plugin_name: "LowPrio".to_string(),
            folder_name: "200_2001".to_string(),
            required_file: "LowPrio.uplugin".to_string(),
            download_url: String::new(),
            fallback_url: String::new(),
            sha256: String::new(),
            size: 0,
            priority: 50,
            group: String::new(),
            conflict_policy: String::new(),
        };
        let mod_high_prio = CurseforgeModSpec {
            mod_id: "100".to_string(),
            file_id: "1002".to_string(),
            name: "High Priority Mod".to_string(),
            slug: "high-prio".to_string(),
            plugin_name: "HighPrio".to_string(),
            folder_name: "100_1002".to_string(),
            required_file: "HighPrio.uplugin".to_string(),
            download_url: String::new(),
            fallback_url: String::new(),
            sha256: String::new(),
            size: 0,
            priority: 10,
            group: String::new(),
            conflict_policy: String::new(),
        };

        let mut root = serde_json::json!({
            "installedMods": [
                {
                    "status": "Invalid",
                    "pathOnDisk": "87986/999_1",
                    "enabled": false,
                    "details": { "iD": 999 }
                },
                {
                    "status": "Normal",
                    "pathOnDisk": "87986/777_1",
                    "enabled": true,
                    "details": { "iD": 777 }
                },
                {
                    "status": "Normal",
                    "pathOnDisk": "87986/200_1999",
                    "enabled": true,
                    "latestUpdatedFile": 0,
                    "details": { "iD": 200, "mainFileId": 1999 }
                }
            ]
        });

        let required = vec![mod_low_prio.clone(), mod_high_prio.clone()];
        apply_mod_registration_to_library(&mut root, &mod_low_prio, &required);
        apply_mod_registration_to_library(&mut root, &mod_high_prio, &required);

        let arr = root["installedMods"].as_array().expect("installedMods array");
        assert_eq!(arr.len(), 4);
        assert_eq!(arr[0]["details"]["iD"], 100);
        assert_eq!(arr[0]["latestUpdatedFile"], 1002);
        assert_eq!(arr[1]["details"]["iD"], 200);
        assert_eq!(arr[1]["latestUpdatedFile"], 2001);
        assert_eq!(arr[2]["details"]["iD"], 777);
        assert_eq!(arr[3]["details"]["iD"], 999);
        assert_eq!(arr[3]["status"], "Invalid");
    }
}

