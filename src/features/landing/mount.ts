import page from './page.html?raw'

// Только статическая разметка из сборки. Данные посетителя в этот шаблон не попадают.
document.getElementById('root')!.innerHTML = page
