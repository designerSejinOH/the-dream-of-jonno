import classnames from "classnames";
import { FaInstagram } from "react-icons/fa";

export const Footer = () => {
  return (
    <footer
      className={classnames(
        "",
        "w-full h-fit flex flex-col justify-start items-start",
        "gap-8 md:gap-4",
        "px-4 py-6 sm:px-6",
      )}
    >
      <p
        className={classnames(
          "hidden md:block",
          "text-xs md:text-sm",
          "text-zinc-600 font-medium",
        )}
      >
        본 웹사이트는 2026 꿈의 스튜디오 사업의 일환으로 제작되었습니다.
      </p>

      <div
        className={classnames(
          "w-full h-fit flex flex-col gap-8 md:gap-0 md:flex-row justify-start md:justify-between items-start md:items-center",
        )}
      >
        <div
          className={classnames(
            "",
            "w-full h-fit flex flex-row flex-wrap justify-start items-center",
            "gap-x-8 gap-y-3 md:gap-y-4",
          )}
        >
          {[
            {
              label: "주최",
              logos: [{ name: "문화체육관광부", file: "mcst" }],
            },
            {
              label: "주관",
              logos: [
                { name: "한국문화예술교육진흥원", file: "arte" },
                { name: "종로문화재단", file: "jongno-foundation" },
              ],
            },
            {
              label: "후원",
              logos: [{ name: "종로구", file: "jongno-gu" }],
            },
          ].map(({ label, logos }) => (
            <div
              key={label}
              className={classnames(
                "",
                "w-fit h-fit flex flex-row justify-start items-center",
                "gap-2 md:gap-3",
              )}
            >
              <span
                className={classnames(
                  "text-xs md:text-sm",
                  "font-medium text-zinc-600",
                )}
              >
                {label}
              </span>
              <div
                className={classnames(
                  "",
                  "w-fit h-fit flex flex-row gap-2 justify-start items-center",
                )}
              >
                {/* 파일 이름은 영어로: 한글 파일명은 맥(NFD)과 서버(NFC) 표기가 달라 배포에서 404가 남 */}
                {logos.map(({ name, file }) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={file}
                    src={`/logo/${file}.png`}
                    className="h-7 md:h-10"
                    alt={name}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div
          className={classnames(
            "shrink-0",
            "w-fit h-fit flex flex-col gap-3 justify-start items-start",
          )}
        >
          <p
            className={classnames(
              "block md:hidden",
              "text-xs md:text-sm",
              "text-zinc-600 font-medium",
            )}
          >
            본 웹사이트는 2026 꿈의 스튜디오 사업의 일환으로 제작되었습니다.
          </p>
          {/* <a
            href="https://www.instagram.com/dreamstudiojongno/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="꿈의 스튜디오 종로 인스타그램 (새 창)"
            className={classnames(
              "inline-flex items-center gap-1.5",
              "text-xs md:text-sm",
              "font-semibold text-zinc-700 transition-colors hover:text-zinc-950",
            )}
          >
            <FaInstagram className="size-4 md:size-[18px]" aria-hidden />
            @dreamstudiojongno
          </a> */}
          <div
            className={classnames(
              "text-xs md:text-sm",
              "text-zinc-600 font-medium",
            )}
          >
            © {new Date().getFullYear()} 꿈의 스튜디오 종로.
          </div>
        </div>
      </div>
    </footer>
  );
};
