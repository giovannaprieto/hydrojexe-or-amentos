/* eslint-disable jsx-a11y/alt-text -- <Image> aqui é do @react-pdf, não é <img> HTML */
import { Image, View } from "@react-pdf/renderer";

/** Infográfico "Como funciona a medição individual" — vai em toda proposta com TSS. */
export function TssComoFunciona({ src }: { src: string }) {
  return (
    <View wrap={false} style={{ marginTop: 10, marginBottom: 4, alignItems: "center" }}>
      <Image src={src} style={{ width: "88%" }} />
    </View>
  );
}
