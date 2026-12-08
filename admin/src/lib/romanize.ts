/*
 * 한글 이름 → slug 추천 (국어의 로마자 표기법을 단순화한 버전).
 * 성은 흔히 쓰는 표기(김 → kim, 이 → lee)를 우선합니다. 추천값일 뿐이라 직접 고쳐 쓰면 됩니다.
 */

const INITIALS = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"];
const VOWELS = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"];
const FINALS = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"];

const SURNAMES: Record<string, string> = {
  김: "kim", 이: "lee", 박: "park", 최: "choi", 정: "jung", 강: "kang", 조: "cho",
  윤: "yoon", 장: "jang", 임: "lim", 한: "han", 오: "oh", 서: "seo", 신: "shin",
  권: "kwon", 황: "hwang", 안: "ahn", 송: "song", 류: "ryu", 유: "yoo", 홍: "hong",
  전: "jeon", 고: "ko", 문: "moon", 양: "yang", 손: "son", 배: "bae", 백: "baek",
  허: "heo", 남: "nam", 심: "shim", 노: "noh", 하: "ha", 곽: "kwak", 성: "sung",
  차: "cha", 주: "joo", 우: "woo", 구: "koo", 민: "min", 나: "na", 진: "jin",
  지: "ji", 엄: "eom", 채: "chae", 원: "won", 천: "cheon", 방: "bang", 공: "kong",
  현: "hyun", 함: "ham", 변: "byun", 염: "yeom", 여: "yeo", 추: "choo", 도: "do",
  석: "seok", 선: "sun", 설: "seol", 마: "ma", 길: "gil", 연: "yeon", 표: "pyo",
  명: "myung", 기: "ki", 반: "ban", 왕: "wang", 금: "keum", 옥: "ok", 인: "in",
  제: "je", 모: "mo", 탁: "tak", 국: "kook", 은: "eun", 용: "yong", 예: "ye", 경: "kyung",
};

function romanizeSyllable(char: string) {
  const code = char.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return /[a-z0-9]/i.test(char) ? char.toLowerCase() : "";
  const initial = Math.floor(code / 588);
  const vowel = Math.floor((code % 588) / 28);
  const final = code % 28;
  return INITIALS[initial]! + VOWELS[vowel]! + FINALS[final]!;
}

export function suggestSlug(name: string) {
  const chars = [...name.trim().replace(/\s+/g, "")];
  if (chars.length === 0) return "";
  const hangul = /[가-힣]/.test(chars[0]!);
  if (!hangul) {
    return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  // 두 글자 이상이면 첫 글자를 성으로 봅니다.
  if (chars.length >= 2) {
    const surname = SURNAMES[chars[0]!] ?? romanizeSyllable(chars[0]!);
    return `${surname}-${chars.slice(1).map(romanizeSyllable).join("")}`;
  }
  return chars.map(romanizeSyllable).join("");
}
