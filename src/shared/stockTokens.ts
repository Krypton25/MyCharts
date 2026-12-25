// Tokens of listed companies and funds traded on Binance ("TSLAB" follows Tesla): they show the logo of the share they
// follow. Taken on 2026-12-22 from the names the exchange gives its products ("Tesla (bStocks)"): the final B alone
// proves nothing (BNB, SHIB, ARB...). A token listed later has a drawn badge until it is added here.

// Token = ticker + B
const US = (
  'AAOI AAPL ADBE AGPU ALAB AMAT AMC AMD AMZN APP ARM ARTY ASML ASTS AVGO AXTI BABA BB BE BMNR BNC BOT BSP ' +
  'CBRS COHR COIN COST CRCL CRDO CRM CRWD CRWV CYPH DELL DJT DRAM EWJ EWT EWY EWZ EWZS FLNC FRHC FWDI GEV ' +
  'GLW GME GOOGL GPRO GS HIMS HOOD HPE IBIT IBM IGV INTC INTW IREN IWM JPM KORU KSTR LITE LLY MDB MELI ' +
  'META MRNA MRVL MSFT MSTR MU MUU MVLL NBIS NFLX NOK NU NVDA ORCL PDD PENG PLTR PYPL QCOM QNT QQQ RDDT ' +
  'RKLB SECZ SHAZ SKDD SKHY SKUU SMCI SMH SNDK SNXX SOXL SOXS SOXX SPCX SPY SQQQ STX TMF TQQQ TSLA TSM ' +
  'TTWO USAR USDE UVXY VST WDC WEN ZM'
).split(' ')

export const STOCK_TOKENS: Record<string, string | undefined> = {
  ...Object.fromEntries(US.map((ticker) => [`${ticker}B`, ticker])),
  BRKBB: 'BRK-B',
  BYDB: '1211.HK',
  GIGADEVB: '3986.HK',
  MINIMAXB: '0100.HK',
  POPMARTB: '9992.HK',
  TENCENTB: '0700.HK',
  XIAOMIB: '1810.HK',
  ZHIPUB: '2513.HK',
  ZHONGJIB: '3308.HK'
}
