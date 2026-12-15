import type { Ref } from "react";
import { preload } from "react-dom";
import Image, { getImageProps, type ImageProps } from "next/image";
import { roleArt, type RoleId } from "@/lib/roles";
import { WIDE_ART_SIZES } from "@/lib/site";

// The art is 510x340 landscape, but cards crop it to a 2:3 portrait, so the image is drawn ~2.25x wider than
// the card. `sizes` must describe the drawn image, not the card, or next/image picks a variant that is too small.
const SIZES = { card: "510px", thumb: "510px", hero: WIDE_ART_SIZES, modal: "(min-width: 900px) 420px, 100vw", replay: "(min-width: 1600px) 220px, 120px" };

type Props = Omit<ImageProps, "src" | "width" | "height" | "sizes" | "quality" | "alt"> & {
  id: RoleId;
  variant: keyof typeof SIZES;
  alt?: string;
  ref?: Ref<HTMLImageElement>;
};

export function RoleArt({ id, variant, alt = "", ...rest }: Props) {
  return <Image src={roleArt(id)} width={510} height={340} sizes={SIZES[variant]} quality={75} alt={alt} {...rest} />;
}

/** Warm the browser cache with the exact variant <RoleArt> will request. */
export function preloadRoleArt(id: RoleId, variant: keyof typeof SIZES) {
  const { props } = getImageProps({ src: roleArt(id), width: 510, height: 340, sizes: SIZES[variant], quality: 75, alt: "" });
  preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: props.sizes });
}
