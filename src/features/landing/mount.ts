import page from './page.html?raw'

document.documentElement.dataset.view = location.hash.startsWith('#lemur') ? 'lemur' : 'fennec'
// Только статическая разметка из сборки. Данные посетителя в этот шаблон не попадают.
document.getElementById('root')!.innerHTML = page
