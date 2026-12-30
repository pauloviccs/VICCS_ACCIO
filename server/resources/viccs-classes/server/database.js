// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Persistência MariaDB do Domínio Escolar
// Arquivo: server/database.js (migration viccs-classes:1)
// ═══════════════════════════════════════════════════════════════

'use strict';

function dedupeRowsByKey(rows, keyFn) {
    if (!Array.isArray(rows) || rows.length <= 1) return Array.isArray(rows) ? rows : [];
    const seen = new Set();
    const out = [];
    for (const row of rows) {
        if (!row) continue;
        const key = keyFn(row);
        if (key === null || key === undefined || key === '') {
            out.push(row);
            continue;
        }
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(row);
    }
    return out;
}

function createClassesDatabase({ mysql, logger }) {
    let ready = false;

    async function init() {
        if (!mysql || typeof mysql.migrate !== 'function') {
            throw new Error('[viccs-classes] Dependência hmp-mysql indisponível');
        }
        await mysql.migrate('viccs-classes', [
            {
                version: 1,
                name: 'create viccs_classes core academic tables',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_class_teachers (
                        character_id INT NOT NULL PRIMARY KEY,
                        account_id INT NULL,
                        display_name VARCHAR(96) NOT NULL,
                        subjects_json TEXT NOT NULL,
                        office_room VARCHAR(96) NOT NULL DEFAULT '',
                        bio VARCHAR(400) NOT NULL DEFAULT '',
                        era_id VARCHAR(64) NOT NULL DEFAULT 'post-war-2000s',
                        active TINYINT(1) NOT NULL DEFAULT 1,
                        assigned_by INT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_teachers_active (active)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_class_subjects (
                        id VARCHAR(48) NOT NULL PRIMARY KEY,
                        name VARCHAR(96) NOT NULL,
                        short_name VARCHAR(48) NOT NULL,
                        icon VARCHAR(255) NOT NULL DEFAULT '',
                        description VARCHAR(300) NOT NULL DEFAULT '',
                        sort_order INT NOT NULL DEFAULT 100
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_class_lessons (
                        id VARCHAR(64) NOT NULL PRIMARY KEY,
                        subject_id VARCHAR(48) NOT NULL,
                        academic_year TINYINT UNSIGNED NOT NULL DEFAULT 1,
                        lesson_number TINYINT UNSIGNED NOT NULL DEFAULT 1,
                        title VARCHAR(140) NOT NULL,
                        description VARCHAR(400) NOT NULL DEFAULT '',
                        spell_id VARCHAR(64) NULL,
                        sort_order INT NOT NULL DEFAULT 100,
                        INDEX idx_lessons_subject_year (subject_id, academic_year)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_class_offerings (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        term_id VARCHAR(48) NOT NULL DEFAULT '2000-2001-s1',
                        subject_id VARCHAR(48) NOT NULL,
                        lesson_id VARCHAR(64) NOT NULL,
                        academic_year TINYINT UNSIGNED NOT NULL DEFAULT 1,
                        teacher_character_id INT NOT NULL,
                        teacher_name VARCHAR(96) NOT NULL,
                        starts_at DATETIME NOT NULL,
                        duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 60,
                        room VARCHAR(96) NOT NULL,
                        allowed_houses_json TEXT NOT NULL,
                        max_seats SMALLINT UNSIGNED NOT NULL DEFAULT 25,
                        materials_text VARCHAR(800) NOT NULL DEFAULT '',
                        status VARCHAR(24) NOT NULL DEFAULT 'open',
                        cancel_reason VARCHAR(240) NOT NULL DEFAULT '',
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_offerings_starts (starts_at),
                        INDEX idx_offerings_teacher (teacher_character_id),
                        INDEX idx_offerings_year_status (academic_year, status)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_class_enrollments (
                        offering_id BIGINT UNSIGNED NOT NULL,
                        character_id INT NOT NULL,
                        character_name VARCHAR(96) NOT NULL,
                        house VARCHAR(24) NOT NULL DEFAULT 'unaffiliated',
                        academic_year TINYINT UNSIGNED NOT NULL DEFAULT 1,
                        attendance_status VARCHAR(24) NOT NULL DEFAULT 'enrolled',
                        enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (offering_id, character_id),
                        INDEX idx_enroll_char (character_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_class_completions (
                        character_id INT NOT NULL,
                        lesson_id VARCHAR(64) NOT NULL,
                        subject_id VARCHAR(48) NOT NULL,
                        offering_id BIGINT UNSIGNED NULL,
                        completion_type VARCHAR(24) NOT NULL DEFAULT 'attended',
                        teacher_name VARCHAR(96) NOT NULL DEFAULT '',
                        completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, lesson_id),
                        INDEX idx_comp_char_subject (character_id, subject_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_class_makeups (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        character_id INT NOT NULL,
                        term_id VARCHAR(48) NOT NULL DEFAULT '2000-2001-s1',
                        subject_id VARCHAR(48) NOT NULL,
                        lesson_id VARCHAR(64) NOT NULL,
                        tutor_label VARCHAR(96) NOT NULL DEFAULT '',
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        UNIQUE KEY uq_makeup_char_lesson (character_id, lesson_id),
                        INDEX idx_makeup_char_week (character_id, subject_id, created_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_class_learning_sessions (
                        session_id VARCHAR(64) NOT NULL PRIMARY KEY,
                        offering_id BIGINT UNSIGNED NULL,
                        lesson_id VARCHAR(64) NULL,
                        spell_id VARCHAR(64) NOT NULL,
                        teacher_character_id INT NOT NULL,
                        student_character_id INT NOT NULL,
                        student_name VARCHAR(96) NOT NULL,
                        is_practice TINYINT(1) NOT NULL DEFAULT 0,
                        attempts_used TINYINT UNSIGNED NOT NULL DEFAULT 0,
                        max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 3,
                        status VARCHAR(24) NOT NULL DEFAULT 'waiting',
                        last_reason VARCHAR(80) NOT NULL DEFAULT '',
                        expires_at DATETIME NOT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_learn_teacher (teacher_character_id, created_at),
                        INDEX idx_learn_student (student_character_id, status)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_house_point_entries (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        term_id VARCHAR(48) NOT NULL DEFAULT '2000-2001-s1',
                        house VARCHAR(24) NOT NULL,
                        student_character_id INT NULL,
                        student_name VARCHAR(96) NULL,
                        actor_character_id INT NULL,
                        actor_name VARCHAR(96) NOT NULL,
                        actor_role VARCHAR(32) NOT NULL DEFAULT 'teacher',
                        amount INT NOT NULL,
                        reason VARCHAR(160) NOT NULL,
                        offering_id BIGINT UNSIGNED NULL,
                        reference VARCHAR(160) NOT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        UNIQUE KEY uq_point_entry_ref (reference),
                        INDEX idx_point_student (student_character_id, created_at),
                        INDEX idx_point_actor (actor_character_id, created_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 2,
                name: 'create viccs_character_professions table',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_professions (
                        character_id INT NOT NULL PRIMARY KEY,
                        profession_id VARCHAR(64) NOT NULL,
                        profession_label VARCHAR(96) NOT NULL,
                        profession_category VARCHAR(64) NOT NULL DEFAULT '',
                        assigned_by INT NULL,
                        reason VARCHAR(240) NOT NULL DEFAULT '',
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_char_prof_id (profession_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 3,
                name: 'add icon and archived soft-delete columns to viccs_class_lessons',
                statements: [
                    'ALTER TABLE viccs_class_lessons ADD COLUMN IF NOT EXISTS icon VARCHAR(255) DEFAULT NULL',
                    'ALTER TABLE viccs_class_lessons ADD COLUMN IF NOT EXISTS archived TINYINT(1) NOT NULL DEFAULT 0',
                ],
            },
        ]);
        ready = true;
        try {
            const counts = await getLessonCounts();
            if (counts.totalCount > 0 && counts.activeCount === 0) {
                const restored = await reactivateArchivedLessons();
                logger?.info?.(`Todas as lições estavam arquivadas — reativadas automaticamente (total=${counts.totalCount}, afetadas=${restored.affected})`);
            }
        } catch (err) {
            logger?.warn?.(`Falha ao verificar lições arquivadas no init: ${err instanceof Error ? err.message : String(err)}`);
        }
        logger?.info?.('Tabelas viccs_class_*, viccs_house_point_entries e viccs_character_professions verificadas (v3)');
    }

    async function getLessonCounts() {
        const row = await mysql.single(
            'SELECT COUNT(*) AS total_cnt, SUM(CASE WHEN COALESCE(archived, 0) = 0 THEN 1 ELSE 0 END) AS active_cnt FROM viccs_class_lessons',
            [],
        );
        return {
            totalCount: Number(row?.total_cnt || 0),
            activeCount: Number(row?.active_cnt || 0),
        };
    }

    async function reactivateArchivedLessons() {
        const res = await mysql.query(
            'UPDATE viccs_class_lessons SET archived = 0 WHERE archived = 1',
            [],
        );
        const affected = Number(res?.affectedRows ?? res?.changedRows ?? 0);
        return { affected };
    }

    async function seedCatalog(subjects = [], lessons = []) {
        for (const s of subjects) {
            await mysql.query(
                `INSERT INTO viccs_class_subjects (id, name, short_name, icon, description, sort_order)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                   name = VALUES(name),
                   short_name = VALUES(short_name),
                   icon = VALUES(icon),
                   description = VALUES(description),
                   sort_order = VALUES(sort_order)`,
                [s.id, s.name, s.shortName || s.name, s.icon || '', s.description || '', Number(s.sortOrder) || 100],
            );
        }
        for (const l of lessons) {
            await mysql.query(
                `INSERT IGNORE INTO viccs_class_lessons (id, subject_id, academic_year, lesson_number, title, description, spell_id, sort_order)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [l.id, l.subjectId, Number(l.academicYear) || 1, Number(l.lessonNumber) || 1, l.title, l.description || '', l.spellId || null, Number(l.sortOrder) || 100],
            );
        }
    }

    return {
        isReady: () => ready,
        init,
        seedCatalog,
        // Teachers
        async getTeacher(characterId) {
            return await mysql.single(
                'SELECT * FROM viccs_class_teachers WHERE character_id = ? AND active = 1',
                [Number(characterId)],
            );
        },
        async listTeachers({ includeInactive = false } = {}) {
            if (includeInactive) {
                return await mysql.query('SELECT * FROM viccs_class_teachers ORDER BY display_name ASC');
            }
            return await mysql.query('SELECT * FROM viccs_class_teachers WHERE active = 1 ORDER BY display_name ASC');
        },
        async upsertTeacher({ characterId, accountId = null, displayName, subjects = [], officeRoom = '', bio = '', eraId = 'post-war-2000s', active = true, assignedBy = null }) {
            await mysql.query(
                `INSERT INTO viccs_class_teachers
                    (character_id, account_id, display_name, subjects_json, office_room, bio, era_id, active, assigned_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    account_id = VALUES(account_id),
                    display_name = VALUES(display_name),
                    subjects_json = VALUES(subjects_json),
                    office_room = VALUES(office_room),
                    bio = VALUES(bio),
                    era_id = VALUES(era_id),
                    active = VALUES(active),
                    assigned_by = VALUES(assigned_by)`,
                [
                    Number(characterId),
                    accountId ? Number(accountId) : null,
                    String(displayName || 'Professor'),
                    JSON.stringify(Array.isArray(subjects) ? subjects : []),
                    String(officeRoom || ''),
                    String(bio || '').slice(0, 400),
                    String(eraId || 'post-war-2000s'),
                    active ? 1 : 0,
                    assignedBy ? Number(assignedBy) : null,
                ],
            );
            return await mysql.single('SELECT * FROM viccs_class_teachers WHERE character_id = ?', [Number(characterId)]);
        },
        // Catalog queries
        async listSubjects() {
            return await mysql.query('SELECT * FROM viccs_class_subjects ORDER BY sort_order ASC, name ASC');
        },
        async listLessons(academicYear = null, { includeArchived = false } = {}) {
            const wheres = [];
            const params = [];
            if (!includeArchived) wheres.push('COALESCE(archived, 0) = 0');
            if (academicYear) {
                wheres.push('academic_year = ?');
                params.push(Number(academicYear));
            }
            const whereSql = wheres.length ? ` WHERE ${wheres.join(' AND ')}` : '';
            const orderSql = academicYear
                ? ' ORDER BY subject_id ASC, lesson_number ASC'
                : ' ORDER BY academic_year ASC, subject_id ASC, lesson_number ASC';
            return await mysql.query(`SELECT * FROM viccs_class_lessons${whereSql}${orderSql}`, params);
        },
        async getLesson(id) {
            return await mysql.single('SELECT * FROM viccs_class_lessons WHERE id = ?', [String(id)]);
        },
        async createLesson(lesson = {}) {
            await mysql.query(
                `INSERT INTO viccs_class_lessons
                    (id, subject_id, academic_year, lesson_number, title, description, spell_id, icon, sort_order, archived)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
                [
                    String(lesson.id).slice(0, 64),
                    String(lesson.subjectId).slice(0, 48),
                    Math.max(1, Math.min(7, Number(lesson.academicYear) || 1)),
                    Math.max(1, Math.min(30, Number(lesson.lessonNumber) || 1)),
                    String(lesson.title || '').slice(0, 140),
                    String(lesson.description || '').slice(0, 400),
                    lesson.spellId ? String(lesson.spellId).slice(0, 64) : null,
                    lesson.icon ? String(lesson.icon).slice(0, 255) : null,
                    Number.isFinite(Number(lesson.sortOrder)) ? Number(lesson.sortOrder) : (Number(lesson.lessonNumber) || 1) * 10,
                ],
            );
            return await mysql.single('SELECT * FROM viccs_class_lessons WHERE id = ?', [String(lesson.id)]);
        },
        async updateLesson(id, patch = {}) {
            await mysql.query(
                `UPDATE viccs_class_lessons SET
                    subject_id = ?,
                    academic_year = ?,
                    lesson_number = ?,
                    title = ?,
                    description = ?,
                    spell_id = ?,
                    icon = ?
                 WHERE id = ?`,
                [
                    String(patch.subjectId),
                    Math.max(1, Math.min(7, Number(patch.academicYear) || 1)),
                    Math.max(1, Math.min(30, Number(patch.lessonNumber) || 1)),
                    String(patch.title || '').slice(0, 140),
                    String(patch.description || '').slice(0, 400),
                    patch.spellId ? String(patch.spellId).slice(0, 64) : null,
                    patch.icon ? String(patch.icon).slice(0, 255) : null,
                    String(id),
                ],
            );
            return await mysql.single('SELECT * FROM viccs_class_lessons WHERE id = ?', [String(id)]);
        },
        async archiveLesson(id) {
            await mysql.query(
                'UPDATE viccs_class_lessons SET archived = 1 WHERE id = ?',
                [String(id)],
            );
            return await mysql.single('SELECT * FROM viccs_class_lessons WHERE id = ?', [String(id)]);
        },
        getLessonCounts,
        reactivateArchivedLessons,
        // Offerings
        async getOffering(id) {
            return await mysql.single('SELECT * FROM viccs_class_offerings WHERE id = ?', [Number(id)]);
        },
        async listOfferings({ teacherCharacterId = null, academicYear = null, includeCancelled = true } = {}) {
            const wheres = [];
            const params = [];
            if (teacherCharacterId) { wheres.push('teacher_character_id = ?'); params.push(Number(teacherCharacterId)); }
            if (academicYear) { wheres.push('academic_year = ?'); params.push(Number(academicYear)); }
            if (!includeCancelled) { wheres.push("status <> 'cancelled'"); }
            const sql = `SELECT * FROM viccs_class_offerings${wheres.length ? ' WHERE ' + wheres.join(' AND ') : ''} ORDER BY starts_at ASC`;
            return await mysql.query(sql, params);
        },
        async createOffering(o) {
            const id = await mysql.insert(
                `INSERT INTO viccs_class_offerings
                    (term_id, subject_id, lesson_id, academic_year, teacher_character_id, teacher_name, starts_at, duration_minutes, room, allowed_houses_json, max_seats, materials_text, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    o.termId, o.subjectId, o.lessonId, Number(o.academicYear) || 1,
                    Number(o.teacherCharacterId), o.teacherName, o.startsAt,
                    Number(o.durationMinutes) || 60, o.room,
                    JSON.stringify(Array.isArray(o.allowedHouses) ? o.allowedHouses : ['all']),
                    Number(o.maxSeats) || 25, String(o.materialsText || '').slice(0, 800), o.status || 'open',
                ],
            );
            return await mysql.single('SELECT * FROM viccs_class_offerings WHERE id = ?', [id]);
        },
        async updateOffering(id, patch) {
            await mysql.query(
                `UPDATE viccs_class_offerings SET
                    subject_id = ?, lesson_id = ?, academic_year = ?, starts_at = ?, duration_minutes = ?,
                    room = ?, allowed_houses_json = ?, max_seats = ?, materials_text = ?, status = ?, cancel_reason = ?
                 WHERE id = ?`,
                [
                    patch.subjectId, patch.lessonId, Number(patch.academicYear) || 1, patch.startsAt,
                    Number(patch.durationMinutes) || 60, patch.room,
                    JSON.stringify(Array.isArray(patch.allowedHouses) ? patch.allowedHouses : ['all']),
                    Number(patch.maxSeats) || 25, String(patch.materialsText || '').slice(0, 800),
                    patch.status || 'open', String(patch.cancelReason || '').slice(0, 240), Number(id),
                ],
            );
            return await mysql.single('SELECT * FROM viccs_class_offerings WHERE id = ?', [Number(id)]);
        },
        // Enrollments
        async listEnrollmentsForOffering(offeringId) {
            const rows = await mysql.query(
                'SELECT * FROM viccs_class_enrollments WHERE offering_id = ? ORDER BY character_name ASC, character_id ASC',
                [Number(offeringId)],
            );
            return dedupeRowsByKey(rows, (r) => Number(r.character_id));
        },
        async listEnrollmentsForCharacter(characterId) {
            return await mysql.query(
                'SELECT * FROM viccs_class_enrollments WHERE character_id = ? ORDER BY enrolled_at DESC',
                [Number(characterId)],
            );
        },
        async countEnrollmentsForOffering(offeringId) {
            const row = await mysql.single(
                "SELECT COUNT(DISTINCT character_id) AS cnt FROM viccs_class_enrollments WHERE offering_id = ? AND attendance_status <> 'withdrawn'",
                [Number(offeringId)],
            );
            return Number(row?.cnt || 0);
        },
        async upsertEnrollment({ offeringId, characterId, characterName, house, academicYear, attendanceStatus = 'enrolled' }) {
            await mysql.query(
                `INSERT INTO viccs_class_enrollments
                    (offering_id, character_id, character_name, house, academic_year, attendance_status)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    character_name = VALUES(character_name),
                    house = VALUES(house),
                    academic_year = VALUES(academic_year),
                    attendance_status = VALUES(attendance_status)`,
                [Number(offeringId), Number(characterId), String(characterName || 'Aluno'), String(house || 'unaffiliated'), Number(academicYear) || 1, String(attendanceStatus)],
            );
        },
        async deleteEnrollment(offeringId, characterId) {
            await mysql.query(
                'DELETE FROM viccs_class_enrollments WHERE offering_id = ? AND character_id = ?',
                [Number(offeringId), Number(characterId)],
            );
        },
        // Completions
        async listCompletionsForCharacter(characterId) {
            return await mysql.query(
                'SELECT * FROM viccs_class_completions WHERE character_id = ? ORDER BY completed_at DESC',
                [Number(characterId)],
            );
        },
        async upsertCompletion({ characterId, lessonId, subjectId, offeringId = null, completionType = 'attended', teacherName = '' }) {
            await mysql.query(
                `INSERT INTO viccs_class_completions
                    (character_id, lesson_id, subject_id, offering_id, completion_type, teacher_name)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    teacher_name = IF(teacher_name = '', VALUES(teacher_name), teacher_name)`,
                [Number(characterId), String(lessonId), String(subjectId), offeringId ? Number(offeringId) : null, String(completionType), String(teacherName || '')],
            );
        },
        // Makeups
        async listMakeupsForCharacter(characterId, termId = null) {
            if (termId) {
                return await mysql.query(
                    'SELECT * FROM viccs_class_makeups WHERE character_id = ? AND term_id = ? ORDER BY created_at DESC',
                    [Number(characterId), String(termId)],
                );
            }
            return await mysql.query(
                'SELECT * FROM viccs_class_makeups WHERE character_id = ? ORDER BY created_at DESC',
                [Number(characterId)],
            );
        },
        async insertMakeup({ characterId, termId, subjectId, lessonId, tutorLabel }) {
            await mysql.query(
                `INSERT INTO viccs_class_makeups (character_id, term_id, subject_id, lesson_id, tutor_label)
                 VALUES (?, ?, ?, ?, ?)`,
                [Number(characterId), String(termId), String(subjectId), String(lessonId), String(tutorLabel || '')],
            );
        },
        // Learning minigame sessions
        async createLearningSession(s) {
            await mysql.query(
                `INSERT INTO viccs_class_learning_sessions
                    (session_id, offering_id, lesson_id, spell_id, teacher_character_id, student_character_id, student_name, is_practice, attempts_used, max_attempts, status, last_reason, expires_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    s.sessionId, s.offeringId ? Number(s.offeringId) : null, s.lessonId || null,
                    s.spellId, Number(s.teacherCharacterId), Number(s.studentCharacterId),
                    s.studentName, s.isPractice ? 1 : 0, Number(s.attemptsUsed) || 0,
                    Number(s.maxAttempts) || 3, s.status || 'waiting', s.lastReason || '', s.expiresAt,
                ],
            );
            return await mysql.single('SELECT * FROM viccs_class_learning_sessions WHERE session_id = ?', [s.sessionId]);
        },
        async getLearningSession(sessionId) {
            return await mysql.single('SELECT * FROM viccs_class_learning_sessions WHERE session_id = ?', [String(sessionId)]);
        },
        async updateLearningSession(sessionId, { attemptsUsed, status, lastReason }) {
            await mysql.query(
                `UPDATE viccs_class_learning_sessions
                 SET attempts_used = ?, status = ?, last_reason = ?
                 WHERE session_id = ?`,
                [Number(attemptsUsed) || 0, String(status), String(lastReason || '').slice(0, 80), String(sessionId)],
            );
            return await mysql.single('SELECT * FROM viccs_class_learning_sessions WHERE session_id = ?', [String(sessionId)]);
        },
        async listLearningSessionsForTeacher(teacherCharacterId, offeringId = null, { statusFilter = null } = {}) {
            const wheres = ['teacher_character_id = ?'];
            const params = [Number(teacherCharacterId)];
            if (offeringId) {
                wheres.push('offering_id = ?');
                params.push(Number(offeringId));
            }
            if (statusFilter === 'active') {
                wheres.push("status IN ('waiting', 'in_progress')");
            } else if (statusFilter === 'history') {
                wheres.push("status NOT IN ('waiting', 'in_progress')");
            }
            const rows = await mysql.query(
                `SELECT * FROM viccs_class_learning_sessions WHERE ${wheres.join(' AND ')} ORDER BY CASE WHEN status IN ('waiting', 'in_progress') THEN 0 ELSE 1 END ASC, created_at DESC, session_id DESC LIMIT 80`,
                params,
            );
            return dedupeRowsByKey(rows, (r) => String(r.session_id || ''));
        },
        async expireStaleLearningSessions() {
            const res = await mysql.query(
                "UPDATE viccs_class_learning_sessions SET status = 'expired', last_reason = IF(last_reason = '', 'expired', last_reason) WHERE status IN ('waiting', 'in_progress') AND expires_at < NOW()",
                [],
            );
            return Number(res?.affectedRows ?? res?.changedRows ?? 0);
        },
        async cancelLearningSession(sessionId, teacherCharId = null, { isStaff = false } = {}) {
            const sid = String(sessionId || '').trim();
            if (!sid) return null;
            if (!isStaff && teacherCharId !== null && teacherCharId !== undefined) {
                await mysql.query(
                    "UPDATE viccs_class_learning_sessions SET status = 'cancelled', last_reason = 'cancelled_by_teacher' WHERE session_id = ? AND teacher_character_id = ? AND status IN ('waiting', 'in_progress')",
                    [sid, Number(teacherCharId)],
                );
            } else {
                await mysql.query(
                    "UPDATE viccs_class_learning_sessions SET status = 'cancelled', last_reason = 'cancelled_by_teacher' WHERE session_id = ? AND status IN ('waiting', 'in_progress')",
                    [sid],
                );
            }
            return await mysql.single('SELECT * FROM viccs_class_learning_sessions WHERE session_id = ?', [sid]);
        },
        async deleteLearningSession(sessionId, teacherCharId = null, { isStaff = false } = {}) {
            const sid = String(sessionId || '').trim();
            if (!sid) return 0;
            const res = (!isStaff && teacherCharId !== null && teacherCharId !== undefined)
                ? await mysql.query(
                    'DELETE FROM viccs_class_learning_sessions WHERE session_id = ? AND teacher_character_id = ?',
                    [sid, Number(teacherCharId)],
                )
                : await mysql.query(
                    'DELETE FROM viccs_class_learning_sessions WHERE session_id = ?',
                    [sid],
                );
            return Number(res?.affectedRows ?? 0);
        },
        async purgeExpiredSessions(teacherCharId = null, { isStaff = false } = {}) {
            const res = (!isStaff && teacherCharId !== null && teacherCharId !== undefined)
                ? await mysql.query(
                    "DELETE FROM viccs_class_learning_sessions WHERE teacher_character_id = ? AND status IN ('expired', 'cancelled')",
                    [Number(teacherCharId)],
                )
                : await mysql.query(
                    "DELETE FROM viccs_class_learning_sessions WHERE status IN ('expired', 'cancelled')",
                    [],
                );
            return Number(res?.affectedRows ?? 0);
        },
        // Nominal house points entries
        async insertHousePointEntry(e) {
            await mysql.query(
                `INSERT INTO viccs_house_point_entries
                    (term_id, house, student_character_id, student_name, actor_character_id, actor_name, actor_role, amount, reason, offering_id, reference)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    e.termId, e.house, e.studentCharacterId ? Number(e.studentCharacterId) : null,
                    e.studentName || null, e.actorCharacterId ? Number(e.actorCharacterId) : null,
                    e.actorName, e.actorRole || 'teacher', Number(e.amount), String(e.reason || '').slice(0, 160),
                    e.offeringId ? Number(e.offeringId) : null, e.reference,
                ],
            );
        },
        async listHousePointEntriesForStudent(studentCharacterId, limit = 25) {
            return await mysql.query(
                'SELECT * FROM viccs_house_point_entries WHERE student_character_id = ? ORDER BY id DESC LIMIT ?',
                [Number(studentCharacterId), Math.max(1, Math.min(100, Number(limit) || 25))],
            );
        },
        // Character professions (v2)
        async getProfession(characterId) {
            return await mysql.single(
                'SELECT * FROM viccs_character_professions WHERE character_id = ?',
                [Number(characterId)],
            );
        },
        async listProfessions(characterIds = null) {
            if (Array.isArray(characterIds) && characterIds.length > 0) {
                const clean = characterIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0);
                if (!clean.length) return [];
                const placeholders = clean.map(() => '?').join(', ');
                return await mysql.query(
                    `SELECT * FROM viccs_character_professions WHERE character_id IN (${placeholders})`,
                    clean,
                );
            }
            return await mysql.query('SELECT * FROM viccs_character_professions ORDER BY character_id ASC');
        },
        async upsertProfession({ characterId, professionId, professionLabel, professionCategory = '', assignedBy = null, reason = '' }) {
            await mysql.query(
                `INSERT INTO viccs_character_professions
                    (character_id, profession_id, profession_label, profession_category, assigned_by, reason)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    profession_id = VALUES(profession_id),
                    profession_label = VALUES(profession_label),
                    profession_category = VALUES(profession_category),
                    assigned_by = VALUES(assigned_by),
                    reason = VALUES(reason)`,
                [
                    Number(characterId),
                    String(professionId || '').slice(0, 64),
                    String(professionLabel || '').slice(0, 96),
                    String(professionCategory || '').slice(0, 64),
                    assignedBy ? Number(assignedBy) : null,
                    String(reason || '').slice(0, 240),
                ],
            );
            return await mysql.single('SELECT * FROM viccs_character_professions WHERE character_id = ?', [Number(characterId)]);
        },
        async deleteProfession(characterId) {
            await mysql.query('DELETE FROM viccs_character_professions WHERE character_id = ?', [Number(characterId)]);
            return true;
        },
    };
}

module.exports = { createClassesDatabase };

