import { Dialog } from "@base-ui/react/dialog";
import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ProfilePicture } from "../components/profile-picture";

import { useSession } from "@/auth/session";
import { FormButton } from "@/components/form-controls";
import type { ProfileActions } from "./profile-settings";

async function croppedPicture(source: string, area: Area): Promise<Blob> {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not crop the image.");
  context.drawImage(
    image,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    512,
    512,
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Could not crop the image.")),
      "image/png",
    ),
  );
}

export function PictureEditor({ busy, save, request }: ProfileActions) {
  const { refreshPicture, notify } = useSession();
  const fileInput = useRef<HTMLInputElement>(null);

  const [source, setSource] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);

  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source);
    },
    [source],
  );

  function savePicture() {
    if (!source || !area) return;
    return save(async () => {
      const body = new FormData();
      body.append("picture", await croppedPicture(source, area), "profile.png");
      await request("profile-picture", body);
      refreshPicture();
      setSource(null);
      notify("Profile picture updated.");
    });
  }

  return (
    <>
      <button
        type="button"
        aria-label="Change profile picture"
        onClick={() => fileInput.current?.click()}
        className="group/cover relative float-left mr-6 mb-4 flex size-28 items-center justify-center overflow-hidden rounded-full bg-neutral-700 text-4xl font-semibold text-white"
      >
        <ProfilePicture size={256} />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity duration-200 group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100 motion-reduce:transition-none">
          <Pencil size={26} />
        </span>
      </button>
      <input
        ref={fileInput}
        className="hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setCrop({ x: 0, y: 0 });
          setZoom(1);
          setArea(null);
          setSource(URL.createObjectURL(file));
        }}
      />

      <Dialog.Root
        open={!!source}
        onOpenChange={(open) => {
          if (!open && !busy) setSource(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60" />
          <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-5 text-neutral-950 shadow-xl dark:bg-neutral-900 dark:text-white">
            <Dialog.Title className="mb-1 text-xl font-semibold">
              Crop profile picture
            </Dialog.Title>
            <Dialog.Description className="mb-4 text-sm text-neutral-500 dark:text-neutral-400">
              Drag to reposition and use the slider to zoom.
            </Dialog.Description>
            <div className="relative h-64 overflow-hidden rounded-xl bg-neutral-800 sm:h-80">
              {source && (
                <Cropper
                  image={source}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  cropShape="round"
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={(_, pixels) => setArea(pixels)}
                />
              )}
            </div>
            <label className="mt-4 flex items-center gap-3 text-sm">
              Zoom
              <input
                aria-label="Zoom"
                className="flex-1"
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <FormButton
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setSource(null)}
              >
                Cancel
              </FormButton>
              <FormButton
                type="button"
                disabled={busy || !area}
                onClick={savePicture}
              >
                {busy ? "Saving…" : "Save picture"}
              </FormButton>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
