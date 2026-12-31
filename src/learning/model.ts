import { samples, sampleById, type Sample } from '../designbook/demo/exam'
import { questions, type Question } from '../designbook/study'

export function installBank(bank: { questions: unknown[] }) {
  const valid = bank.questions.filter(
    (q): q is Question =>
      typeof q === 'object' &&
      q !== null &&
      'id' in q &&
      'stem' in q &&
      'correct' in q &&
      Array.isArray(q.correct),
  )
  const exercises = valid.filter((q): q is Sample => 'exam' in q)
  questions.splice(0, questions.length, ...valid.filter((q) => !('exam' in q)))
  samples.splice(0, samples.length, ...exercises)
  sampleById.clear()
  for (const q of exercises) sampleById.set(q.id, q)
}
