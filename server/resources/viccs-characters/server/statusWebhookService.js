// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Application Status Webhook Formatter & Dispatcher
// Arquivo: server/statusWebhookService.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_AVATAR_URL =
    'https://btxwhsbccfwhajrmopzm.supabase.co/storage/v1/object/public/assets/logohigh.jpg';

const HOUSE_LABELS_PT = Object.freeze({
    gryffindor: 'Grifinória',
    slytherin: 'Sonserina',
    ravenclaw: 'Corvinal',
    hufflepuff: 'Lufa-Lufa',
});

const HOUSE_MOTTOS_PT = Object.freeze({
    gryffindor: 'Onde habitam os corações indômitos',
    slytherin: 'Aqueles de grande ambição e astúcia',
    ravenclaw: 'O espírito sem limites é o maior tesouro',
    hufflepuff: 'Onde a lealdade e o esforço imperam',
});

const HOUSE_COLORS = Object.freeze({
    gryffindor: 0x9c1b28,
    slytherin: 0x1a6b3c,
    ravenclaw: 0x0b4f8a,
    hufflepuff: 0xd4a844,
});

const STATUS_COLORS = Object.freeze({
    approved: 0x1fa463,
    rejected: 0x9c1b28,
    pending: 0xd4a844,
});

function normalizeApplicationStatus(rawStatus) {
    const clean = String(rawStatus || '').trim().toLowerCase();
    if (clean === 'approved' || clean === 'rejected' || clean === 'pending') {
        return clean;
    }
    return null;
}

function formatServerTicketNumber(app) {
    const regNum = Number(app?.registration_number);
    if (Number.isFinite(regNum) && regNum > 0) {
        return `#ACCIO-${String(Math.trunc(regNum)).padStart(4, '0')}`;
    }
    const shortId = app?.id
        ? String(app.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()
        : '';
    return shortId ? `#ACCIO-${shortId}` : '#ACCIO-PIONEER';
}

function formatBloodLabel(bloodStatus) {
    if (bloodStatus === 'pure-blood') return 'Sangue Puro';
    if (bloodStatus === 'muggle-born') return 'Nascido Trouxa';
    return 'Mestiço';
}

function formatDormitoryLabel(dormitory) {
    return dormitory === 'witch' ? 'Bruxa (Ala Feminina)' : 'Bruxo (Ala Masculina)';
}

function resolveServerWebhookTarget(status, config = {}, env = process.env) {
    const normalized = normalizeApplicationStatus(status);
    if (!normalized) return null;

    const webhooksCfg = config.webhooks || {};
    if (webhooksCfg.enabled === false) return null;

    if (normalized === 'pending' && webhooksCfg.notifyOnPending === false) return null;
    if (normalized === 'approved' && webhooksCfg.notifyOnApproved === false) return null;
    if (normalized === 'rejected' && webhooksCfg.notifyOnRejected === false) return null;

    const destinationMap = webhooksCfg.destinations || {};
    const defaultDest = `application_${normalized}`;
    const destination = String(destinationMap[normalized] || defaultDest).trim().toLowerCase();

    const envKeys = {
        approved: ['VICCS_WEBHOOK_APPROVED_URL', 'HMP_WEBHOOKS_APPROVED_URL'],
        rejected: ['VICCS_WEBHOOK_REJECTED_URL', 'HMP_WEBHOOKS_REJECTED_URL'],
        pending: ['VICCS_WEBHOOK_PENDING_URL', 'HMP_WEBHOOKS_PENDING_URL'],
    };

    let url = '';
    for (const envKey of envKeys[normalized] || []) {
        const candidate = String(env?.[envKey] || '').trim();
        if (candidate) {
            url = candidate;
            break;
        }
    }
    if (!url) {
        url = String(webhooksCfg.urls?.[normalized] || '').trim();
    }

    const username = normalized === 'approved' ? 'Expresso de Hogwarts' : 'Ministério da Magia';
    const avatarUrl = String(webhooksCfg.avatarUrl || DEFAULT_AVATAR_URL).trim() || DEFAULT_AVATAR_URL;

    return {
        status: normalized,
        destination,
        url,
        username,
        avatarUrl,
    };
}

function resolveSortingWebhookTarget(config = {}, env = process.env) {
    const webhooksCfg = config.webhooks || {};
    if (webhooksCfg.enabled === false || webhooksCfg.notifyOnSortingCompleted === false) {
        return null;
    }

    const destination = String(webhooksCfg.destinations?.sortingHat || 'sorting_hat').trim().toLowerCase();
    const url =
        String(env?.VICCS_WEBHOOK_SORTING_URL || '').trim()
        || String(env?.HMP_WEBHOOKS_SORTING_URL || '').trim()
        || String(webhooksCfg.urls?.sortingHat || '').trim();

    return {
        status: 'sorting_completed',
        destination,
        url,
        username: 'Chapéu Seletor',
        avatarUrl: String(webhooksCfg.avatarUrl || DEFAULT_AVATAR_URL).trim() || DEFAULT_AVATAR_URL,
    };
}

/**
 * Monta mensagem normalizada compatível com `hmp-webhooks` e fallback HTTP Discord.
 */
function buildServerApplicationWebhookMessage(app, options = {}) {
    const status = normalizeApplicationStatus(options.status || app?.status || 'pending') || 'pending';
    const previousStatus = normalizeApplicationStatus(options.previousStatus);
    const ticket = formatServerTicketNumber(app);
    const fullName = [app?.first_name, app?.last_name].filter(Boolean).join(' ').trim() || 'Bruxo(a)';
    const preferredKey = String(app?.preferred_house || 'gryffindor').trim().toLowerCase();
    const sortedKey = String(app?.sorted_house || '').trim().toLowerCase();
    const resolvedHouseKey = HOUSE_LABELS_PT[sortedKey] ? sortedKey : (HOUSE_LABELS_PT[preferredKey] ? preferredKey : 'gryffindor');
    const houseLabel = HOUSE_LABELS_PT[resolvedHouseKey] || 'Grifinória';
    const preferredHouseLabel = HOUSE_LABELS_PT[preferredKey] || 'Grifinória';
    const wordCount = Math.max(0, Math.trunc(Number(app?.word_count || 0)));
    const reviewerNotes = String(app?.reviewer_notes || '').trim();
    const reviewedBy = String(app?.reviewed_by || '').trim() || 'Gabinete Ministerial';
    const discordId = String(app?.discord_id || '').trim();
    const discordUsername = String(app?.discord_username || 'Bruxo').trim();
    const mention = discordId ? `<@${discordId}>` : discordUsername;
    const avatarUrl = String(options.avatarUrl || DEFAULT_AVATAR_URL).trim() || DEFAULT_AVATAR_URL;
    const timestamp = new Date().toISOString();

    if (status === 'approved') {
        const fields = [
            { name: '🎫 Bilhete do Expresso', value: `\`${ticket}\``, inline: true },
            { name: '🦉 Bruxo(a) Convocado(a)', value: `**${discordUsername}**\n${mention}\n\`ID: ${discordId || 'N/A'}\``, inline: true },
            { name: '🧙 Personagem', value: `**${fullName}**`, inline: true },
            { name: sortedKey ? '🎩 Casa Definida' : '🏰 Casa Pretendida', value: `**${houseLabel}**`, inline: true },
            {
                name: '🩸 Linhagem & Ala',
                value: `${formatBloodLabel(app?.blood_status)} • ${formatDormitoryLabel(app?.dormitory)}`,
                inline: true,
            },
            {
                name: '🪄 Varinha Registrada',
                value: `**${app?.wand_wood || 'Carvalho Inglês'}** • ${app?.wand_core || 'Pena de Fênix'}\n${app?.wand_length || '11 polegadas'} (${app?.wand_flexibility || 'Firme'})`,
                inline: true,
            },
            {
                name: '🚂 Próximo Passo de Embarque',
                value:
                    'Acesse o portal **ACCIO Roleplay**, abra sua ficha aprovada e gere o **Código de Personagem (`ACCIO-XXXXXXXX`)** para entrar na Plataforma 9¾ e sincronizar seu perfil no servidor.',
                inline: false,
            },
            { name: '🔏 Selado por', value: `**${reviewedBy}**`, inline: true },
        ];

        if (reviewerNotes) {
            fields.push({ name: '📜 Despacho do Examinador', value: reviewerNotes.slice(0, 1000), inline: false });
        }

        return {
            username: options.username || 'Expresso de Hogwarts',
            avatarUrl,
            thumbnailUrl: String(app?.discord_avatar || '').trim() || avatarUrl,
            discordId,
            content: discordId ? `🚂 Passagem liberada para <@${discordId}> — **${fullName}**!` : undefined,
            title: `🚂 EMBARQUE AUTORIZADO NO EXPRESSO DE HOGWARTS — ${ticket}`,
            description: `A carta de admissão de **${fullName}** foi selada com louvor! Seu assento no **Expresso de Hogwarts** está oficialmente reservado no **ACCIO Roleplay (Arcane MP)**.`,
            color: HOUSE_COLORS[resolvedHouseKey] || STATUS_COLORS.approved,
            fields,
            footer: 'Expresso de Hogwarts • Plataforma 9¾ — Passagem Oficial Emitida',
            timestamp,
        };
    }

    if (status === 'rejected') {
        const fields = [
            { name: '🎫 Bilhete de Registro', value: `\`${ticket}\``, inline: true },
            { name: '👤 Bruxo(a) (Discord)', value: `**${discordUsername}**\n${mention}\n\`ID: ${discordId || 'N/A'}\``, inline: true },
            { name: '🧙 Personagem', value: `**${fullName}**`, inline: true },
            { name: '🏰 Casa Solicitada', value: `**${preferredHouseLabel}**`, inline: true },
            { name: '⚖️ Parecer Oficial', value: `**${reviewedBy}**`, inline: true },
            {
                name: '📋 Motivo / Devolutiva Ministerial',
                value: reviewerNotes
                    ? reviewerNotes.slice(0, 1000)
                    : 'Sua ficha não atendeu aos critérios vigentes do edital nesta avaliação. Revise o preenchimento e a coerência da crônica antes de uma nova submissão.',
                inline: false,
            },
            {
                name: '🕯️ Como Proceder',
                value: 'Consulte os detalhes acima no portal **ACCIO Roleplay**, ajuste os pontos indicados e envie uma nova inscrição para reavaliação.',
                inline: false,
            },
        ];

        return {
            username: options.username || 'Ministério da Magia',
            avatarUrl,
            thumbnailUrl: String(app?.discord_avatar || '').trim() || avatarUrl,
            discordId,
            content: discordId ? `⚖️ Parecer emitido para <@${discordId}> — **${fullName}**` : undefined,
            title: `⚖️ DESPACHO MINISTERIAL: FICHA INDEFERIDA — ${ticket}`,
            description: `Após escrutínio do Departamento de Admissões do **Ministério da Magia**, o pré-registro de **${fullName}** não pôde ser homologado neste momento.`,
            color: STATUS_COLORS.rejected,
            fields,
            footer: 'Ministério da Magia • Escritório de Registro e Admissão Arcana',
            timestamp,
        };
    }

    const isReturning = previousStatus === 'approved' || previousStatus === 'rejected';
    const rawExcerpt = String(app?.backstory_excerpt || app?.character_backstory || '').trim();
    const previewStory =
        rawExcerpt.length > 420
            ? `${rawExcerpt.slice(0, 420).trim()}...\n\n*(Crônica completa com **${wordCount.toLocaleString('pt-BR')}** palavras disponível no Painel Ministerial)*`
            : rawExcerpt;

    const fields = [
        { name: '🎫 Bilhete do Expresso', value: `\`${ticket}\``, inline: true },
        { name: '👤 Bruxo(a) (Discord)', value: `**${discordUsername}**\n${mention}\n\`ID: ${discordId || 'N/A'}\``, inline: true },
        { name: '🏰 Casa Solicitada', value: `**${preferredHouseLabel}**`, inline: true },
        { name: '🧙 Nome do Personagem', value: `**${fullName}**`, inline: true },
        {
            name: '🩸 Linhagem & Dormitório',
            value: `${formatBloodLabel(app?.blood_status)} • ${formatDormitoryLabel(app?.dormitory)}`,
            inline: true,
        },
        {
            name: '🪄 Varinha Escolhida',
            value: `**${app?.wand_wood || 'Carvalho Inglês'}** • ${app?.wand_core || 'Pena de Fênix'}\n${app?.wand_length || '11 polegadas'} (${app?.wand_flexibility || 'Firme'})`,
            inline: false,
        },
    ];

    if (previewStory) {
        fields.push({
            name: `📖 Crônica do Personagem (${wordCount.toLocaleString('pt-BR')} palavras)`,
            value: previewStory,
            inline: false,
        });
    }

    if (reviewerNotes) {
        fields.push({ name: '📝 Nota do Cartório Ministerial', value: reviewerNotes.slice(0, 1000), inline: false });
    }

    fields.push(
        {
            name: '⏳ Status Ministerial',
            value: isReturning ? '**Retornada para Reanálise da Equipe**' : '**Em Análise da Magizoologia & Whitelist**',
            inline: true,
        },
        { name: '🎮 Servidor', value: '⚡ **ACCIO Roleplay (Arcane MP)**', inline: true },
    );

    return {
        username: options.username || 'Ministério da Magia',
        avatarUrl,
        thumbnailUrl: String(app?.discord_avatar || '').trim() || avatarUrl,
        discordId,
        content: discordId
            ? (isReturning
                ? `⏳ Ficha de <@${discordId}> (**${fullName}**) retornou à fila de análise ministerial.`
                : `📜 Novo pergaminho recebido de <@${discordId}> — **${fullName}** aguarda análise ministerial.`)
            : undefined,
        title: isReturning
            ? `⏳ FICHA RETORNADA PARA ANÁLISE MINISTERIAL — ${ticket}`
            : `⏳ NOVO PRÉ-REGISTRO EM ANÁLISE MINISTERIAL — ${ticket}`,
        description: isReturning
            ? `O pergaminho de **${fullName}** foi reencaminhado ao arquivo de pendências por **${reviewedBy}** e aguarda nova deliberação.`
            : `Um novo bruxo protocolou sua crônica oficial no **Ministério da Magia** e aguarda triagem para embarque no **Expresso de Hogwarts**!`,
        color: STATUS_COLORS.pending,
        fields,
        footer: 'Ministério da Magia • Protocolo de Triagem & Whitelist Oficial',
        timestamp,
    };
}

function buildServerSortingWebhookMessage({ profile = null, wand = null, sorting = {}, player = null, avatarUrl, username } = {}) {
    const houseSlug = String(sorting?.primaryHouse || profile?.house || 'gryffindor').trim().toLowerCase();
    const houseLabel = HOUSE_LABELS_PT[houseSlug] || 'Grifinória';
    const houseMotto = HOUSE_MOTTOS_PT[houseSlug] || '';
    const secondarySlug = String(sorting?.secondaryHouse || profile?.secondary_house || '').trim().toLowerCase();
    const secondaryLabel = HOUSE_LABELS_PT[secondarySlug] || null;
    const preferredSlug = String(sorting?.preferredHouse || profile?.preferred_house || '').trim().toLowerCase();
    const preferredLabel = HOUSE_LABELS_PT[preferredSlug] || null;
    const isHatstall = Boolean(sorting?.hatstall ?? profile?.hatstall);
    const characterId = Number(sorting?.characterId || profile?.character_id || 0);
    const fullName = String(profile?.full_name || player?.nickname || `Bruxo #${characterId || '?'}`).trim();
    const discordId = String(profile?.discord_id || '').trim();
    const mention = discordId ? `<@${discordId}>` : fullName;
    const resolvedAvatar = String(avatarUrl || DEFAULT_AVATAR_URL).trim() || DEFAULT_AVATAR_URL;
    const playerChoice = sorting?.playerChoice ? String(sorting.playerChoice).trim() : '';

    let deliberationText = 'Julgamento soberano do Chapéu Seletor no Salão Principal.';
    if (playerChoice === 'portal_preference' && preferredLabel) {
        deliberationText = `Desejo pessoal acolhido pelo Chapéu — preferência declarada no Portal (**${preferredLabel}**) prevaleceu.`;
    } else if (playerChoice === 'sorting_result' && preferredLabel && preferredSlug !== houseSlug) {
        deliberationText = `O(a) estudante aceitou o veredito do Chapéu (**${houseLabel}**) sobre sua preferência inicial (**${preferredLabel}**).`;
    } else if (isHatstall && secondaryLabel) {
        deliberationText = `Raro **Hatstall** entre **${houseLabel}** e **${secondaryLabel}** decidido na deliberação final.`;
    } else if (preferredLabel && preferredSlug === houseSlug) {
        deliberationText = `Veredito sintonizado com a inclinação declarada no Portal (**${preferredLabel}**).`;
    }

    const fields = [
        {
            name: '🧙 Estudante',
            value: discordId ? `**${fullName}**\n${mention}\n\`ID In-Game: #${characterId || '?'}\`` : `**${fullName}**\n\`ID In-Game: #${characterId || '?'}\``,
            inline: true,
        },
        {
            name: '🏰 Casa Designada',
            value: houseMotto ? `**${houseLabel}**\n*${houseMotto}*` : `**${houseLabel}**`,
            inline: true,
        },
        {
            name: '⚖️ Deliberação do Chapéu',
            value: deliberationText,
            inline: false,
        },
    ];

    if (profile?.blood_status || profile?.dormitory) {
        fields.push({
            name: '🩸 Linhagem & Ala',
            value: `${formatBloodLabel(profile.blood_status)} • ${formatDormitoryLabel(profile.dormitory)}`,
            inline: true,
        });
    }

    if (wand?.wood) {
        fields.push({
            name: '🪄 Varinha',
            value: `**${wand.wood}** • ${wand.core || 'Pena de Fênix'}\n${wand.length || '11 polegadas'} (${wand.flexibility || 'Firme'})`,
            inline: true,
        });
    }

    if (preferredLabel) {
        fields.push({
            name: '📜 Preferência no Portal',
            value: `**${preferredLabel}**`,
            inline: true,
        });
    }

    return {
        username: username || 'Chapéu Seletor',
        avatarUrl: resolvedAvatar,
        thumbnailUrl: resolvedAvatar,
        discordId,
        content: discordId
            ? `🎩 O Chapéu Seletor bradou **${houseLabel.toUpperCase()}** para <@${discordId}> (**${fullName}**)!`
            : `🎩 O Chapéu Seletor bradou **${houseLabel.toUpperCase()}** para **${fullName}**!`,
        title: `🎩 VEREDITO DO CHAPÉU SELETOR — ${houseLabel.toUpperCase()}`,
        description: `Diante de todo o Salão Principal de Hogwarts, o **Chapéu Seletor** pronunciou sua decisão definitiva para **${fullName}**.`,
        color: HOUSE_COLORS[houseSlug] || STATUS_COLORS.pending,
        fields,
        footer: 'Chapéu Seletor • Cerimônia de Seleção do Salão Principal',
        timestamp: new Date().toISOString(),
    };
}

function toDiscordHttpBody(message) {
    const embed = {
        title: message.title,
        description: message.description,
        color: message.color,
        fields: message.fields,
        footer: message.footer ? { text: message.footer } : undefined,
        timestamp: message.timestamp,
        thumbnail: message.thumbnailUrl ? { url: message.thumbnailUrl } : undefined,
    };

    return {
        username: message.username,
        avatar_url: message.avatarUrl,
        content: message.content || undefined,
        allowed_mentions: message.discordId ? { users: [message.discordId] } : { parse: [] },
        embeds: [embed],
    };
}

function createApplicationWebhookDispatcher({ viccsCore, config, env = process.env, fetchImpl = globalThis.fetch, logger }) {
    function canUseHmpDestination(webhooksApi, destinationId) {
        if (!webhooksApi || typeof webhooksApi.send !== 'function') return false;
        if (typeof webhooksApi.status !== 'function') return true;
        try {
            const st = webhooksApi.status();
            if (!st?.enabled || st.state !== 'ready') return false;
            const dest = Array.isArray(st.destinations)
                ? st.destinations.find((d) => d.id === destinationId)
                : null;
            return Boolean(dest && dest.enabled && dest.configured);
        } catch (_) {
            return false;
        }
    }

    async function sendMessageViaTarget(target, message) {
        if (!target) return { ok: false, reason: 'disabled_or_unsupported' };

        const webhooksApi = viccsCore?.ecosystem?.getApi
            ? viccsCore.ecosystem.getApi('hmp-webhooks')
            : viccsCore?.safeImport?.('hmp-webhooks');

        if (canUseHmpDestination(webhooksApi, target.destination)) {
            const accepted = webhooksApi.send(target.destination, message);
            if (accepted) {
                return { ok: true, method: 'hmp-webhooks', destination: target.destination, status: target.status };
            }
        }

        if (target.url && typeof fetchImpl === 'function') {
            try {
                const response = await fetchImpl(target.url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(toDiscordHttpBody(message)),
                });
                if (response.ok || response.status === 204) {
                    return { ok: true, method: 'direct-http', destination: target.destination, status: target.status };
                }
                logger?.warn?.(`Fallback webhook HTTP retornou ${response.status} para destino '${target.destination}'`);
            } catch (err) {
                logger?.warn?.(`Falha no fallback webhook HTTP (${target.destination}): ${err instanceof Error ? err.message : String(err)}`);
            }
        }

        return { ok: false, reason: 'no_available_channel', destination: target.destination, status: target.status };
    }

    async function dispatch(app, options = {}) {
        const target = resolveServerWebhookTarget(options.status || app?.status, config, env);
        if (!target) return { ok: false, reason: 'disabled_or_unsupported' };

        const message = buildServerApplicationWebhookMessage(app, {
            ...options,
            status: target.status,
            username: target.username,
            avatarUrl: target.avatarUrl,
        });

        return await sendMessageViaTarget(target, message);
    }

    async function dispatchSortingResult(context = {}) {
        const target = resolveSortingWebhookTarget(config, env);
        if (!target) return { ok: false, reason: 'disabled_or_unsupported' };

        const message = buildServerSortingWebhookMessage({
            ...context,
            username: target.username,
            avatarUrl: target.avatarUrl,
        });

        return await sendMessageViaTarget(target, message);
    }

    return {
        dispatch,
        dispatchSortingResult,
    };
}

module.exports = {
    DEFAULT_AVATAR_URL,
    normalizeApplicationStatus,
    formatServerTicketNumber,
    resolveServerWebhookTarget,
    resolveSortingWebhookTarget,
    buildServerApplicationWebhookMessage,
    buildServerSortingWebhookMessage,
    toDiscordHttpBody,
    createApplicationWebhookDispatcher,
};

