import { runnerImport } from 'vite'
import { chromium } from '@playwright/test'
const {
  module: { reportLines, dates },
} = await runnerImport('./src/features/progress/model.ts', { configFile: false })

function summary(db, person, profile, period) {
  const format = new Intl.DateTimeFormat('sv-SE', { timeZone: profile.timezone || 'UTC' })
  const learner = profile.role === 'student'
  function selected(item, time) {
    if (item.student_id !== person.id) return false
    const day = format.format(new Date(time))
    return day >= period.start && day <= period.end
  }
  const lessons = db.lessons.filter(
    (l) =>
      selected(l, l.starts_at) &&
      !l.hidden_at &&
      (!learner ||
        (!l.student_excluded_at && (!person.connected_at || l.ends_at > person.connected_at))),
  )
  const results = db.homework
    .filter(
      (w) =>
        selected(w, w.assigned_at) &&
        w.status !== 'cancelled' &&
        (!learner || w.connection_id === person.connection_id),
    )
    .map((w) => ({
      id: w.id,
      title: w.title,
      status: w.status,
      due_at: w.due_at,
      grade: w.grade == null ? null : Number(w.grade),
      maximum: w.maximum == null ? null : Number(w.maximum),
      grading: w.grading,
      issue_id: null,
      version_id: null,
      attempt: null,
      review_positions: [],
      skipped_positions: [],
    }))
  const best = [],
    hints = []
  for (const test of db.issues) {
    if (
      !selected(test, test.issued_at) ||
      test.cancelled_at ||
      (learner && test.connection_id !== person.connection_id)
    )
      continue
    const attempts = test.attempts.filter((a) => !a.stopped_at)
    const rows = (attempts.length ? attempts : [null]).map((a) => {
      const review_positions = [],
        skipped_positions = []
      if (a?.graded_at)
        test.cards.forEach((card, i) => {
          const position = test.exam_revision ? card.origin.position : i + 1
          if (!a.answers[i + 1]) skipped_positions.push(position)
          else if (a.grades[i + 1]?.points < card.max_points) review_positions.push(position)
        })
      return {
        id: a?.id ?? test.id,
        issue_id: test.id,
        title: test.title,
        version_id: test.version_id,
        due_at: test.due_at,
        attempt: a?.number ?? null,
        grade: a?.graded_at ? a.score : null,
        maximum: a?.max_points ?? null,
        grading: 'points',
        status: a?.graded_at
          ? 'graded'
          : a?.submitted_at
            ? 'submitted'
            : a
              ? 'started'
              : 'assigned',
        review_positions,
        skipped_positions,
      }
    })
    results.push(...rows)
    const graded = rows.filter((r) => r.grade != null)
    if (!graded.length) continue
    best.push(graded.reduce((a, b) => (a.grade >= b.grade ? a : b)).id)
    const last = graded.at(-1),
      earlier = new Set(graded.slice(0, -1).flatMap((r) => r.review_positions))
    const hint = (positions, text) => {
      if (positions.length)
        hints.push('«' + test.title + '» № ' + positions.join(', ') + ' — ' + text + '.')
    }
    hint(
      last.review_positions.filter((n) => earlier.has(n)),
      'снова потеряны баллы, разобрать ход решения',
    )
    hint(
      last.review_positions.filter((n) => !earlier.has(n)),
      'разобрать решение',
    )
    hint(last.skipped_positions, 'попробовать пропущенные задания')
    hint(
      [...earlier].filter(
        (n) => ![...last.review_positions, ...last.skipped_positions].includes(n),
      ),
      'получилось исправить',
    )
  }
  const ids = (f) => results.filter(f).map((r) => r.id)
  const check = ids((r) => r.status === 'submitted'),
    revise = ids((r) => r.status === 'revision')
  const overdue = ids(
    (r) =>
      ['assigned', 'revision', 'started'].includes(r.status) &&
      r.due_at &&
      Date.parse(r.due_at) <= Date.now(),
  )
  const next_steps = []
  if (check.length && !learner)
    next_steps.push('Проверить сданные работы (' + check.length + ') и дать обратную связь.')
  if (revise.length) next_steps.push('Вернуться к работам на доработке (' + revise.length + ').')
  if (overdue.length)
    next_steps.push(
      'Обсудить пропущенные сроки (' + overdue.length + ') и договориться о следующей сдаче.',
    )
  return {
    lessons: lessons.filter((l) => l.status === 'completed').length,
    cancelled_lessons: lessons.filter((l) => l.status === 'cancelled').length,
    assignments: new Set(results.map((r) => r.issue_id ?? r.id)).size,
    results,
    check,
    revise,
    overdue,
    best,
    next_steps: [...next_steps, ...hints],
  }
}

function escape(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function html(report) {
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Учебный отчёт</title>
  <style>body{max-width:720px;margin:6vh auto;padding:0 6vw;color:#2b231f;overflow-wrap:anywhere;font:16px/1.55 system-ui,sans-serif}
  header{color:#bb450e;font-weight:650}h1{font-size:30px;margin-bottom:0}ul{padding:0;list-style:none}li{padding:10px 0;border-bottom:1px solid #e8dfd3;break-inside:avoid}
  p{white-space:pre-wrap}aside{background:#fff5e4;border-radius:20px;padding:12px 24px}a{display:inline-block;margin-top:24px;color:#bf4400} @media print{body{margin:0;padding:0}a{display:none}}</style>
  <header>Fenloop / Учебный отчёт</header><h1>${escape(report.name)}</h1>${escape(dates(report))}
  <ul>${report.lines.map((line) => '<li>' + escape(line) + '</li>').join('')}</ul>
  ${report.comment ? '<aside><b>Комментарий репетитора</b><p>' + escape(report.comment) + '</p></aside>' : ''}
  <a href="./${report.token}/pdf">Скачать PDF</a></html>`
}

async function pdf(report) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  try {
    const page = await browser.newPage({ javaScriptEnabled: false })
    await page.setContent(html(report))
    return await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { left: '18mm', right: '18mm', top: '17mm', bottom: '17mm' },
    })
  } finally {
    await browser.close()
  }
}

export async function progress({
  db,
  profile,
  student,
  path,
  method,
  query,
  body,
  id,
  now,
  fail,
  sendFile,
}) {
  const [, , area, key, section, last] = path.split('/')
  if (
    (area === 'students' && ['progress', 'reports'].includes(section)) ||
    (area === 'student' && key === 'progress')
  ) {
    const person = area === 'student' ? student : db.students.find((s) => s.id === key)
    if (!person || (area === 'student' && person.connection_id !== section))
      fail(404, 'Подключение не найдено.')
    if (section !== 'reports') return summary(db, person, profile, Object.fromEntries(query))
    if (method === 'POST') {
      const { start, end, name, comment } = body
      const report = {
        id: id(),
        student_id: person.id,
        connection: person.connection_id,
        start,
        end,
        name,
        comment,
        lines: reportLines(summary(db, person, profile, body)),
        created_at: now(),
        expires_at: null,
        token: null,
      }
      db.reports.unshift(report)
      return { id: report.id }
    }
    const offset = Number(query.get('offset'))
    return db.reports
      .filter((r) => r.student_id === key && r.connection === person.connection_id)
      .slice(offset, offset + Number(query.get('limit') || 100))
      .map(({ token, student_id, connection, ...rest }) => rest)
  }
  if (!['reports', 'shared-reports'].includes(area)) return
  const report = db.reports.find((r) => r.id === key)
  const shared = area === 'shared-reports'
  if (
    !report ||
    db.students.find((s) => s.id === report.student_id)?.connection_id !== report.connection ||
    (shared &&
      (!report.token || section !== report.token || Date.parse(report.expires_at) <= Date.now()))
  )
    fail(404, 'Отчёт недоступен.')
  if (!shared && section === 'link') {
    report.token = body.active ? id() : null
    report.expires_at = body.active ? new Date(Date.now() + 30 * 86400000).toISOString() : null
    return { path: report.token ? '/api/shared-reports/' + key + '/' + report.token : null }
  }
  if ((shared ? last : section) === 'pdf')
    return sendFile(await pdf(report), 'application/pdf', 'Fenloop.pdf')
  if (shared) return sendFile(Buffer.from(html(report)), 'text/html; charset=utf-8')
}
