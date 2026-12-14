import { splitDigits } from "./numeric-split";

/** Texto libre (una dirección) con sus cifras y su código postal en la tipografía de cifras. */
export function NumericText({ text }: { text: string }) {
  return (
    <>
      {splitDigits(text).map((part, index) =>
        part.digits ? (
          <span key={index} className="numeric-inline">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
