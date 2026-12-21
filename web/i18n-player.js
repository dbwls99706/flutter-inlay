// This small vocabulary travels with the exported HTML player. The editor
// registers the rest of its messages separately, before mounting the UI.
const playerWords = {en: {
  '로고를 눌러 메뉴 열기':'Click the logo to open the menu','메뉴를 선택하면 새 탭에서 열려요':'Choose a link to open it in a new tab',
  '메뉴 열기':'Open menu','메뉴 닫기':'Close menu',
  '로고로 접기':'Show logo','UI로 펼치기':'Show buttons','일시정지':'Pause','재생':'Play',
  '로고를 누르면 조각이 펼쳐집니다':'Click the logo to reveal the buttons',
  ' · 재생 중':' · Playing','{0} 선택됨':'Selected {0}','로고':'Logo','플레이어':'Player','버튼':'Buttons',
  '햇살의 조각':'Sunlight','물결 위의 달':'Moon on the water','창가의 오후':'Afternoon by the window',
  '현재 브라우저에서 소리를 재생할 수 없어요.':"This browser couldn't play the audio.",
  '브라우저 소리 재생 권한을 확인해 주세요.':'Allow audio playback in your browser settings.',
  '버튼 주소는 https://, http://, mailto: 또는 #section 형식으로 입력하세요.':'Use a button link starting with https://, http://, mailto: or #.',
  '이어 조립':'Resume','펼쳐 보기':'Spread out','다음 모양으로 변신':'Go to the next shape',
  '자동 재생 끄기':'Pause','자동 재생':'Autoplay','로고를 펼쳐 버튼으로 만들기':'Turn the logo into buttons',
  '{0} 보기':'Show {0}','{0}조각':'{0} pieces','1조각':'1 piece'
}};
function tr(key,...values){
  const dict=playerWords[document.documentElement.lang];
  const str=dict && Object.hasOwn(dict,key)?dict[key]:key;
  return values.length?str.replace(/\{(\d+)\}/g,(_,i)=>values[i]):str
}
function pieceCount(n){
  return n===1?tr('1조각'):tr('{0}조각',n.toLocaleString(document.documentElement.lang))
}
