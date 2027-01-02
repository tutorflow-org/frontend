import ui from '../../styles/ui.css?inline'
import workspace from '../../styles/workspace.css?inline'
import calendar from '../../styles/calendar.css?inline'
import mobile from '../../styles/mobile.css?inline'
import skin from './workbench.css?inline'
import overview from './studentOverview.css?inline'
import finance from './finance.css?inline'
import choice from './choice.css?inline'

export const cabinetStyle = [ui, workspace, calendar, mobile, skin, overview, choice, finance].join(
  '\n',
)
