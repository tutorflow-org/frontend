import '../../styles/landing.css'
import './mount'
import './app.js'
import './features.js'
import './schedule.js'
import './homework.js'
import './finance.js'
import './assistant.js'
import './students.js'
import './pricing.js'
import './tour.js'
import './faq.js'

// The supplied renderings remain visible if WebGL is unavailable.
void import('./motion.js')

// Подгружаем форму отдельно, чтобы кабинет не замедлял первый экран.
const registration = new IntersectionObserver(
  ([entry]) => {
    if (!entry?.isIntersecting) return
    registration.disconnect()
    void import('./Registration')
  },
  { rootMargin: '350px 0px' },
)
registration.observe(document.getElementById('signup')!)
