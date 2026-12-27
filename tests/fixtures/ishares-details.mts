// Small, dated issuer-format fixtures; weights remain fractions of the complete fund.
export const detailedCsv = `Fund Holdings as of,"26/Nov/2026"

Ticker,Name,Sector,Asset Class,Market Value,Weight (%),Notional Value,Shares,Price,Location,Exchange,Market Currency
ASML,ASML HOLDING,Information Technology,Equity,373.13,3.73,373.13,10.00,37.31,Netherlands,Euronext Amsterdam,EUR
7201,NISSAN MOTOR,Consumer Discretionary,Equity,0.50,0.00,0.50,2.00,0.25,Japan,Tokyo Stock Exchange,JPY
AAPL,APPLE,Information Technology,Equity,611.03,6.11,611.03,3.00,203.68,United States,NASDAQ,USD
EUR,EUR CASH,Cash and/or Derivatives,Cash,56.59,0.57,56.59,56.59,1.00,European Union,-,EUR
ESZ6,S&P500 EMINI DEC 26,Cash and/or Derivatives,Futures,0.00,0.00,500.00,1.00,500.00,-,Index And Options Market,USD
`;

export const detailedRows = [
  ["ASML", "ASML HOLDING NV", "Information Technology", "Equity", { raw: 373.13 }, { raw: 3.73129 }, { raw: 373.13 }, { raw: 10 }, "NL0010273215", { raw: 37.31 }, "Netherlands", "Euronext Amsterdam", "EUR"],
  ["7201", "NISSAN MOTOR", "Consumer Discretionary", "Equity", { raw: .50 }, { raw: .00497 }, { raw: .50 }, { raw: 2 }, "JP3672400003", { raw: .25 }, "Japan", "Tokyo Stock Exchange", "JPY"],
  ["AAPL", "APPLE", "Information Technology", "Equity", { raw: 611.03 }, { raw: 6.11033 }, { raw: 611.03 }, { raw: 3 }, "US0378331005", { raw: 203.68 }, "United States", "NASDAQ", "USD"],
  ["EUR", "EUR CASH", "Cash and/or Derivatives", "Cash", { raw: 56.59 }, { raw: .56593 }, { raw: 56.59 }, { raw: 56.59 }, "-", { raw: 1 }, "European Union", "-", "EUR"],
  ["ESZ6", "S&P500 EMINI DEC 26", "Cash and/or Derivatives", "Futures", { raw: 0 }, { raw: 0 }, { raw: 500 }, { raw: 1 }, "-", { raw: 500 }, "-", "Index And Options Market", "USD"],
];

export const detailedJson = JSON.stringify({ aaData: detailedRows });
