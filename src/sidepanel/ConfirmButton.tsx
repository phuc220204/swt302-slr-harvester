import { ReactNode, useEffect, useState } from "react";

/**
 * Nút xóa hai bước. Side panel của Chrome không hiện hộp thoại confirm(), nên bấm lần 1 chỉ đổi nút
 * thành "Bấm lần nữa để xóa" trong 5 giây; bấm lần 2 mới xóa.
 */
export function ConfirmButton({
  onConfirm,
  children,
  confirmText = "Bấm lần nữa để xóa",
  className = "danger",
  title,
  disabled
}: {
  onConfirm: () => void;
  children: ReactNode;
  confirmText?: string;
  className?: string;
  title?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      className={`${className}${armed ? " armed" : ""}`}
      title={title}
      disabled={disabled}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmText : children}
    </button>
  );
}
