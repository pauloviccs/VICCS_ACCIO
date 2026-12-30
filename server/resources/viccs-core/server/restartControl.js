// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Controle de Restart Imersivo (Arquivo Compartilhado)
// Arquivo: server/restartControl.js
//
// Coordena painel admin <-> servidor via `<overridesDir>/.control/`:
//   - server-status.json  (heartbeat 5s: state, bootedAt, activeRestart, stopReadyAt)
//   - restart-request.json (comandos `start` / `cancel` vigiados a cada 2s)
// Zero portas extras. Zero desconexão durante countdown.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MIN_COUNTDOWN_SECONDS = 15;
const MAX_COUNTDOWN_SECONDS = 600;
const HEARTBEAT_INTERVAL_MS = 5000;
const REQUEST_WATCH_INTERVAL_MS = 2000;
const SAVE_TIMEOUT_MS = 10000;

function ensureDir(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}

function atomicWriteJson(targetPath, data) {
    ensureDir(path.dirname(targetPath));
    const nonce = crypto.randomBytes(4).toString('hex');
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${nonce}.tmp`;
    const payload = `${JSON.stringify(data, null, 2)}\n`;
    let fd;
    try {
        fd = fs.openSync(tmpPath, 'w', 0o600);
        fs.writeFileSync(fd, payload, 'utf8');
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = undefined;
        try {
            fs.renameSync(tmpPath, targetPath);
        } catch (renameErr) {
            // Windows AV/indexer transient lock fallback
            if (renameErr && (renameErr.code === 'EPERM' || renameErr.code === 'EBUSY')) {
                fs.copyFileSync(tmpPath, targetPath);
                try { fs.unlinkSync(tmpPath); } catch (_) {}
            } else {
                throw renameErr;
            }
        }
    } catch (err) {
        if (fd !== undefined) {
            try { fs.closeSync(fd); } catch (_) {}
        }
        try {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch (_) {}
        throw err;
    }
}

function readJsonSafe(filePath) {
    try {
        if (!fs.existsSync(filePath)) return null;
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch (_) {
        return null;
    }
}

function withTimeout(promise, timeoutMs, label) {
    let timer = null;
    return new Promise((resolve) => {
        let settled = false;
        const finish = (result) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(result);
        };
        timer = setTimeout(() => {
            finish({ ok: false, timedOut: true, label });
        }, Math.max(50, timeoutMs));
        if (typeof timer.unref === 'function') timer.unref();

        Promise.resolve(promise)
            .then((value) => finish({ ok: true, timedOut: false, label, value }))
            .catch((error) => finish({
                ok: false,
                timedOut: false,
                label,
                error: error instanceof Error ? error.message : String(error),
            }));
    });
}

function clampCountdown(value) {
    const num = Math.trunc(Number(value));
    if (!Number.isFinite(num)) return 60;
    return Math.max(MIN_COUNTDOWN_SECONDS, Math.min(MAX_COUNTDOWN_SECONDS, num));
}

function createRestartControl({
    overridesDir,
    events = null,
    getOptApi = () => null,
    listPlayers = () => [],
    shutdownFn = null,
    logger = null,
    autoRestart = process.env.ACCIO_AUTO_RESTART === '1' || process.env.ACCIO_AUTO_RESTART === 'true',
    heartbeatIntervalMs = HEARTBEAT_INTERVAL_MS,
    watchIntervalMs = REQUEST_WATCH_INTERVAL_MS,
    tickIntervalMs = 1000,
    saveTimeoutMs = SAVE_TIMEOUT_MS,
    minCountdownSeconds = MIN_COUNTDOWN_SECONDS,
    maxCountdownSeconds = MAX_COUNTDOWN_SECONDS,
    nowFn = () => Date.now(),
    bootedAt = new Date().toISOString(),
} = {}) {
    if (!overridesDir || typeof overridesDir !== 'string') {
        throw new TypeError('createRestartControl exige overridesDir.');
    }

    const controlDir = path.join(path.resolve(overridesDir), '.control');
    const statusPath = path.join(controlDir, 'server-status.json');
    const requestPath = path.join(controlDir, 'restart-request.json');

    let state = 'online';
    let activeRestart = null;
    let stopReadyAt = null;
    let lastError = '';
    let lastProcessedRequestId = null;
    let heartbeatTimer = null;
    let watchTimer = null;
    let countdownTimer = null;
    let shutdownInProgress = false;
    let running = false;

    function resolveShutdownFn() {
        if (typeof shutdownFn === 'function') return shutdownFn;
        if (typeof globalThis.Server?.shutdown === 'function') {
            return () => globalThis.Server.shutdown();
        }
        return null;
    }

    function getOnlinePlayers() {
        try {
            const list = listPlayers();
            return Array.isArray(list) ? list.filter((p) => p && p.connected !== false) : [];
        } catch (_) {
            return [];
        }
    }

    function buildStatusPayload() {
        const players = getOnlinePlayers();
        return {
            state,
            pid: process.pid,
            bootedAt,
            lastHeartbeatAt: new Date(nowFn()).toISOString(),
            onlinePlayers: players.length,
            autoRestart: Boolean(autoRestart),
            serverShutdownSupported: Boolean(resolveShutdownFn()),
            activeRestart: activeRestart ? { ...activeRestart } : null,
            stopReadyAt,
            lastError: lastError || null,
        };
    }

    function writeStatus() {
        const payload = buildStatusPayload();
        try {
            atomicWriteJson(statusPath, payload);
        } catch (err) {
            logger?.warn?.(`[restartControl] Falha ao gravar server-status.json: ${err instanceof Error ? err.message : String(err)}`);
        }
        return payload;
    }

    function emitEvent(name, payload) {
        try {
            events?.emit?.(name, payload);
        } catch (err) {
            logger?.warn?.(`[restartControl] Erro ao emitir ${name}: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    function clearCountdownTimer() {
        if (countdownTimer) {
            clearInterval(countdownTimer);
            countdownTimer = null;
        }
    }

    async function runBoundedSavePhase(restartMeta) {
        const deadline = nowFn() + Math.max(200, Number(saveTimeoutMs) || SAVE_TIMEOUT_MS);
        const remainingMs = () => Math.max(100, deadline - nowFn());
        const results = [];

        // 1) hmp-inventory.saveAll() (ou fallback native.save para jogadores online)
        const invApi = getOptApi?.('hmp-inventory');
        if (invApi) {
            if (typeof invApi.saveAll === 'function') {
                results.push(await withTimeout(invApi.saveAll(), remainingMs(), 'hmp-inventory.saveAll'));
            } else if (typeof invApi.native?.save === 'function') {
                const players = getOnlinePlayers();
                if (players.length > 0) {
                    const saves = Promise.allSettled(players.map((p) => invApi.native.save(p)));
                    results.push(await withTimeout(saves, remainingMs(), 'hmp-inventory.native.save'));
                }
            }
        }

        // 2) viccs-needs.saveAll()
        const needsApi = getOptApi?.('viccs-needs');
        if (needsApi && typeof needsApi.saveAll === 'function') {
            results.push(await withTimeout(needsApi.saveAll(), remainingMs(), 'viccs-needs.saveAll'));
        }

        // 3) Evento cooperativo viccs:server:prepareShutdown
        emitEvent('viccs:server:prepareShutdown', {
            id: restartMeta?.id || null,
            reason: restartMeta?.reason || '',
            requestedBy: restartMeta?.requestedBy || null,
            timestamp: nowFn(),
        });

        return results;
    }

    function kickPlayersPolitely(reason) {
        const msg = reason
            ? `Servidor reiniciando: ${reason}. Volte em instantes!`
            : 'Servidor reiniciando para manutenção. Volte em instantes!';
        const players = getOnlinePlayers();
        for (const p of players) {
            try {
                if (typeof p.kick === 'function') {
                    p.kick(msg);
                } else if (typeof p.disconnect === 'function') {
                    p.disconnect(msg);
                }
            } catch (err) {
                logger?.warn?.(`[restartControl] Falha ao desconectar jogador #${p?.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return players.length;
    }

    async function executeShutdownSequence() {
        if (shutdownInProgress) return null;
        shutdownInProgress = true;
        clearCountdownTimer();

        const restartMeta = activeRestart ? { ...activeRestart } : null;
        state = 'saving';
        if (activeRestart) {
            activeRestart = { ...activeRestart, remainingSeconds: 0, state: 'saving' };
        }
        writeStatus();
        emitEvent('viccs:server:restart:saving', {
            id: restartMeta?.id || null,
            reason: restartMeta?.reason || '',
            requestedBy: restartMeta?.requestedBy || null,
            timestamp: nowFn(),
        });

        logger?.info?.(`[restartControl] Iniciando persistência pré-restart (motivo="${restartMeta?.reason || 'manutenção'}")`);
        let saveResults = [];
        try {
            saveResults = await runBoundedSavePhase(restartMeta);
        } catch (err) {
            lastError = err instanceof Error ? err.message : String(err);
            logger?.error?.(`[restartControl] Erro na fase saving: ${lastError}`);
        }

        const kickedCount = kickPlayersPolitely(restartMeta?.reason || '');
        stopReadyAt = new Date(nowFn()).toISOString();
        state = 'stopping';
        if (activeRestart) {
            activeRestart = { ...activeRestart, remainingSeconds: 0, state: 'stopping' };
        }
        const finalStatus = writeStatus();

        emitEvent('viccs:server:restart:stopping', {
            id: restartMeta?.id || null,
            stopReadyAt,
            kickedCount,
            saveResults,
            timestamp: nowFn(),
        });

        const shutdown = resolveShutdownFn();
        if (shutdown) {
            try {
                await shutdown();
            } catch (err) {
                lastError = err instanceof Error ? err.message : String(err);
                logger?.error?.(`[restartControl] Erro ao invocar Server.shutdown(): ${lastError}`);
                writeStatus();
            }
        } else {
            logger?.info?.('[restartControl] Server.shutdown indisponível; aguardando start-server.ps1 (-AutoRestart) encerrar processo.');
        }

        return { status: finalStatus, saveResults, kickedCount };
    }

    function startRestart({
        id = `rst_${nowFn()}_${crypto.randomBytes(3).toString('hex')}`,
        countdownSeconds = 60,
        reason = 'Manutenção programada',
        requestedBy = null,
    } = {}) {
        if (state === 'saving' || state === 'stopping') {
            return { ok: false, reason: 'already_stopping' };
        }

        const rawSec = Math.trunc(Number(countdownSeconds));
        const safeSec = Number.isFinite(rawSec)
            ? Math.max(minCountdownSeconds, Math.min(maxCountdownSeconds, rawSec))
            : clampCountdown(60);

        clearCountdownTimer();
        const startedAtMs = nowFn();
        const cleanReason = String(reason || '').trim().slice(0, 200);
        activeRestart = {
            id: String(id),
            totalSeconds: safeSec,
            remainingSeconds: safeSec,
            reason: cleanReason,
            requestedBy: requestedBy || null,
            startedAt: new Date(startedAtMs).toISOString(),
            targetAt: new Date(startedAtMs + safeSec * 1000).toISOString(),
            state: 'countdown',
        };
        state = 'countdown';
        writeStatus();

        emitEvent('viccs:server:restart:tick', {
            ...activeRestart,
            timestamp: startedAtMs,
        });

        countdownTimer = setInterval(() => {
            if (!activeRestart || state !== 'countdown') {
                clearCountdownTimer();
                return;
            }
            const nextRemaining = Math.max(0, activeRestart.remainingSeconds - 1);
            activeRestart = { ...activeRestart, remainingSeconds: nextRemaining };
            if (nextRemaining <= 0) {
                clearCountdownTimer();
                void executeShutdownSequence();
                return;
            }
            writeStatus();
            emitEvent('viccs:server:restart:tick', {
                ...activeRestart,
                timestamp: nowFn(),
            });
        }, Math.max(20, Number(tickIntervalMs) || 1000));
        if (typeof countdownTimer.unref === 'function') countdownTimer.unref();

        logger?.info?.(`[restartControl] Countdown de restart iniciado: ${safeSec}s (motivo="${cleanReason}")`);
        return { ok: true, activeRestart: { ...activeRestart } };
    }

    function cancelRestart({ reason = 'Cancelado pela administração', requestedBy = null } = {}) {
        if (state === 'saving' || state === 'stopping') {
            return { ok: false, reason: 'cannot_cancel_during_shutdown' };
        }
        if (state !== 'countdown' || !activeRestart) {
            return { ok: true, cancelled: false, state };
        }
        clearCountdownTimer();
        const previous = { ...activeRestart };
        activeRestart = null;
        state = 'online';
        lastError = '';
        writeStatus();

        const cancelPayload = {
            id: previous.id,
            reason: String(reason || '').trim().slice(0, 200),
            cancelledBy: requestedBy || null,
            timestamp: nowFn(),
        };
        emitEvent('viccs:server:restart:cancel', cancelPayload);
        logger?.info?.(`[restartControl] Restart ${previous.id} cancelado (rollback limpo).`);
        return { ok: true, cancelled: true, previous, state };
    }

    function checkRequestFile() {
        const req = readJsonSafe(requestPath);
        if (!req || !req.id || req.id === lastProcessedRequestId) return { processed: false };

        lastProcessedRequestId = String(req.id);
        const action = String(req.action || '').trim().toLowerCase();

        if (action === 'start') {
            const res = startRestart({
                id: req.id,
                countdownSeconds: req.countdownSeconds,
                reason: req.reason,
                requestedBy: req.requestedBy,
            });
            return { processed: true, action, result: res };
        }

        if (action === 'cancel') {
            const res = cancelRestart({
                reason: req.reason,
                requestedBy: req.requestedBy,
            });
            return { processed: true, action, result: res };
        }

        logger?.warn?.(`[restartControl] Ação desconhecida em restart-request.json: "${action}"`);
        return { processed: false, action };
    }

    function start() {
        if (running) return;
        running = true;
        ensureDir(controlDir);
        // Ignora comandos antigos já presentes antes deste boot
        const existingReq = readJsonSafe(requestPath);
        if (existingReq?.id) {
            lastProcessedRequestId = String(existingReq.id);
        }
        writeStatus();

        heartbeatTimer = setInterval(() => {
            writeStatus();
        }, Math.max(200, Number(heartbeatIntervalMs) || HEARTBEAT_INTERVAL_MS));
        if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref();

        watchTimer = setInterval(() => {
            checkRequestFile();
        }, Math.max(200, Number(watchIntervalMs) || REQUEST_WATCH_INTERVAL_MS));
        if (typeof watchTimer.unref === 'function') watchTimer.unref();
    }

    function stop() {
        running = false;
        clearCountdownTimer();
        if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
        }
        if (watchTimer) {
            clearInterval(watchTimer);
            watchTimer = null;
        }
    }

    return Object.freeze({
        controlDir,
        statusPath,
        requestPath,
        start,
        stop,
        startRestart,
        cancelRestart,
        executeShutdownSequence,
        checkRequestFile,
        writeStatus,
        getStatus: buildStatusPayload,
        isRunning: () => running,
    });
}

module.exports = {
    MIN_COUNTDOWN_SECONDS,
    MAX_COUNTDOWN_SECONDS,
    HEARTBEAT_INTERVAL_MS,
    REQUEST_WATCH_INTERVAL_MS,
    SAVE_TIMEOUT_MS,
    atomicWriteJson,
    createRestartControl,
};
