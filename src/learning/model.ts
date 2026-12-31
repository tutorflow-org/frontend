import { samples, sampleById, type Sample } from '../designbook/demo/exam'
import { questions, type Question } from '../designbook/study'

export function installBank({ questions: valid }: { questions: Question[] }) {
  const exercises = valid.filter((q): q is Sample => 'exam' in q)
  questions.splice(0, questions.length, ...valid.filter((q) => !('exam' in q)))
  samples.splice(0, samples.length, ...exercises)
  sampleById.clear()
  for (const q of exercises) sampleById.set(q.id, q)
}
