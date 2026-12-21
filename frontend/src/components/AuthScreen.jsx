import React, { useEffect, useRef, useState, lazy, Suspense } from "react";
const LatarFinlytic = lazy(() => import("./LatarFinlytic")); // latar Bumi sama dengan landing, dimuat terpisah

/* ================================================================
   Layar Login / Register ala Muse (passwordless, kode OTP):
   1) "identitas"  : input nomor ponsel / email -> Lanjut
   2) "otp-login"  : 6 kotak kode (akun sudah terdaftar)
   3) "otp-daftar" : konfirmasi akun baru (satu field kode)
   Belum ada backend: kode dibuat lokal & ditampilkan sebagai
   petunjuk demo supaya flow-nya bisa dicoba sampai masuk.
   ================================================================ */

const LS_ACCOUNTS = "vity_accounts";

function loadAccounts() {
  try {
    return JSON.parse(localStorage.getItem(LS_ACCOUNTS) || "[]");
  } catch {
    return [];
  }
}

function isValidId(v) {
  const t = v.trim();
  if (/\S+@\S+\.\S+/.test(t)) return true; // email
  const digits = t.replace(/[^\d]/g, "");
  return digits.length >= 9 && /^\+?[\d\s-]+$/.test(t); // nomor ponsel
}

function maskId(id) {
  const t = id.trim();
  if (t.includes("@")) {
    const [user, domain] = t.split("@");
    if (user.length <= 2) return `${user[0]}*****@${domain}`;
    return `${user[0]}*****${user[user.length - 1]}@${domain}`;
  }
  const d = t.replace(/[^\d]/g, "");
  return `${d.slice(0, 3)}*****${d.slice(-2)}`;
}

function genCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/* ---------- 6 kotak OTP ---------- */
function OtpBoxes({ value, onChange, error }) {
  const refs = useRef([]);
  const digits = value.padEnd(6, " ").slice(0, 6).split("");

  const setDigit = (i, d) => {
    const next = value.split("");
    next[i] = d;
    onChange(next.join("").slice(0, 6));
  };

  return (
    <div className="flex justify-center gap-1 sm:gap-2.5">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          value={d.trim()}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            if (!v) {
              setDigit(i, "");
              return;
            }
            if (v.length > 1) {
              // tempel kode penuh
              onChange(v.slice(0, 6));
              refs.current[Math.min(v.length, 5)]?.focus();
              return;
            }
            setDigit(i, v);
            if (i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i].trim() && i > 0) {
              refs.current[i - 1]?.focus();
            }
          }}
          onFocus={(e) => e.target.select()}
          className={`h-14 w-[44px] sm:w-[52px] rounded-2xl bg-[#10150f]/90 sm:bg-[#f7f2e7]/[0.07] text-center text-xl font-semibold outline-none border transition-colors ${
            error
              ? "border-danger/70"
              : "border-transparent focus:border-[#d8e04a]"
          }`}
        />
      ))}
    </div>
  );
}

/* ---------- Layar utama ---------- */
export default function AuthScreen({ onSuccess, onKembali }) {
  const [step, setStep] = useState("identitas"); // identitas | otp-login | otp-daftar
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [sentCode, setSentCode] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false); // kode sedang "dikirim" (avatar working)
  const [sukses, setSukses] = useState(false); // tombol berdenyut saat login berhasil
  const [mode, setMode] = useState("masuk"); // masuk | daftar, panel bertukar sisi

  const isRegistered = loadAccounts().includes(identifier.trim());

  const sendCode = (targetStep) => {
    const c = genCode();
    setSentCode(c);
    setCode("");
    setError("");
    setNotice("");
    setStep(targetStep);
  };

  const submitIdentifier = () => {
    if (sending) return;
    if (!isValidId(identifier)) {
      setError("Masukkan email yang valid atau nomor ponsel (min. 9 digit).");
      return;
    }
    setError("");
    /* Simulasi pengiriman kode: avatar beranimasi "working" selama progress */
    setSending(true);
    setTimeout(() => {
      setSending(false);
      sendCode(mode === "daftar" && !isRegistered ? "otp-daftar" : "otp-login");
    }, 900);
  };

  const resend = () => {
    const c = genCode();
    setSentCode(c);
    setCode("");
    setError("");
    setNotice("Kode baru sudah dikirim.");
  };

  const verify = () => {
    if (code !== sentCode) {
      setError("Kode salah. Coba lagi ya.");
      setCode("");
      return;
    }
    const id = identifier.trim();
    if (step === "otp-daftar") {
      const acc = loadAccounts();
      if (!acc.includes(id)) {
        acc.push(id);
        try {
          localStorage.setItem(LS_ACCOUNTS, JSON.stringify(acc));
        } catch {}
      }
    }
    // Denyut sukses dulu (di bawah 400ms), baru masuk aplikasi.
    setSukses(true);
    setTimeout(() => onSuccess(id, remember), 380);
  };

  const back = () => {
    setStep("identitas");
    setCode("");
    setError("");
    setNotice("");
  };

  const canVerify = code.length === 6;

  // Berpindah antara mode masuk dan buat akun, lalu kembali ke langkah awal.
  const gantiMode = () => {
    setMode(mode === "daftar" ? "masuk" : "daftar");
    back();
  };

  // Panel sambutan berisi logo, judul, dan ajakan berpindah mode.
  const panelSambutan = (
    <section className={`relative flex flex-col items-center justify-center overflow-hidden bg-[rgba(12,17,11,0.93)] px-2.5 py-6 text-center sm:bg-[rgba(10,15,11,0.72)] sm:px-10 sm:py-10 sm:backdrop-blur-sm ${mode === "daftar" ? "geser-dari-kiri" : "geser-dari-kanan"}`}>
      {/* Logo bisa diklik untuk kembali ke beranda */}
      <button onClick={onKembali} aria-label="Kembali ke beranda" className="rounded-2xl transition hover:opacity-85 active:scale-[0.98]">
        <img src="/logo-vity.svg" alt="Logo VITY" width="92" height="92" className="h-14 w-14 sm:h-[92px] sm:w-[92px] drop-shadow-[0_14px_34px_rgba(216,224,74,.35)]" />
      </button>
      <h1 className="mt-4 text-[18px] font-semibold leading-[1.25] tracking-tight sm:mt-5 sm:text-[38px]">
        <span className="sm:hidden">Selamat datang</span>
        <span className="hidden sm:inline">{mode === "daftar" ? "Selamat datang" : "Selamat datang kembali"}</span>
        <span className="block font-serif font-normal italic text-[#eef0bd]">di VITY</span>
      </h1>
      <p className="mt-3 hidden max-w-sm text-[15px] leading-relaxed sm:mt-4 sm:block text-[#d4d4d4]">
        {mode === "daftar"
          ? "Buat akun tanpa kata sandi, cukup email atau nomor ponsel dan kode OTP."
          : "Masuk tanpa kata sandi, cukup email atau nomor ponsel dan kode OTP."}
      </p>
      <div className="mt-6 hidden flex-wrap justify-center gap-2 sm:flex text-[12.5px] text-[#f4efe2]/80">
        <span className="rounded-full border border-[#f7f2e7]/10 bg-black/60 px-3.5 py-1.5 backdrop-blur-sm">Chat AI</span>
        <span className="rounded-full border border-[#f7f2e7]/10 bg-black/60 px-3.5 py-1.5 backdrop-blur-sm">Tanya dokumen</span>
        <span className="rounded-full border border-[#f7f2e7]/10 bg-black/60 px-3.5 py-1.5 backdrop-blur-sm">Cari web</span>
        <span className="rounded-full border border-[#f7f2e7]/10 bg-black/60 px-3.5 py-1.5 backdrop-blur-sm">Kalender &amp; Drive</span>
      </div>
      <p className="mt-6 text-[15px] text-[#d4d4d4] sm:mt-8">
        {mode === "daftar" ? "Sudah punya akun? " : "Belum punya akun? "}
        <button
          onClick={gantiMode}
          className="inline-flex min-h-12 items-center font-semibold text-[#d8e04a] underline underline-offset-4 transition hover:text-[#e8ef77]"
        >
          {mode === "daftar" ? "Masuk" : "Buat akun"}
        </button>
      </p>
    </section>
  );

  // Panel formulir berisi isian identitas dan langkah kode OTP.
  const panelFormulir = (
    <section className={`flex flex-col justify-center bg-[#10150f] px-4 py-7 sm:bg-[rgba(16,21,15,0.92)] sm:px-10 sm:py-10 ${mode === "daftar" ? "geser-dari-kanan" : "geser-dari-kiri"}`}>
      {step === "identitas" ? (
        <div className="mx-auto w-full max-w-[420px]">
          <h2 className="text-[23px] font-semibold tracking-tight sm:text-[28px]">
            {mode === "daftar" ? "Buat akun" : "Masuk"}
          </h2>
          <p className="mt-2 text-[13.5px] leading-snug text-[#eee7d8]/60 sm:text-[15px]">
            {mode === "daftar" ? "Daftar dengan email atau nomor ponsel" : "Login dengan email atau nomor ponsel"}
          </p>
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitIdentifier()}
            placeholder="Nomor ponsel atau email"
            autoComplete="username"
            className="mt-5 h-14 w-full rounded-full border border-[#f7f2e7]/15 bg-[#0a0f0b]/70 px-3.5 text-[13.5px] sm:mt-7 sm:px-6 sm:text-[16px] outline-none transition-colors placeholder:text-[#e7dfcf]/40 focus:border-[#d8e04a]/70"
          />
          {error && <p className="mt-3 text-sm text-danger">{error}</p>}
          <p className="mt-3 px-1 text-[12px] leading-relaxed sm:mt-4 sm:px-2 sm:text-[13px] text-[#e7dfcf]/50">
            Kode login akan kami kirim ke nomor ponsel atau email Anda.{" "}
            <span className="text-[#d8e04a]">Pelajari selengkapnya</span>
          </p>
          <button
            onClick={submitIdentifier}
            disabled={sending}
            className="target-besar mt-6 h-14 w-full rounded-full bg-[#d8e04a] text-[16px] font-semibold text-[#171a0b] shadow-[0_14px_40px_rgba(216,224,74,.38)] transition hover:bg-[#e8ef77] active:scale-[0.99] disabled:opacity-60"
          >
            {sending ? "Mengirim kode…" : "Lanjut"}
          </button>
          {sending && (
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="progress-slide h-full w-1/3 rounded-full bg-[#d8e04a]" />
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[420px] text-center">
          <div className="flex items-center">
            <button onClick={back} aria-label="Kembali" className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f7f2e7]/[0.07] text-xl leading-none transition-transform active:scale-95">
              &#8592;
            </button>
          </div>
          {step === "otp-login" ? (
            <>
              <h2 className="mt-4 text-[26px] font-semibold sm:text-[28px]">Masukkan kode Anda</h2>
              <p className="mx-auto mt-4 max-w-[340px] text-[15px] leading-relaxed text-[#eee7d8]/60">
                Untuk login, masukkan kode yang kami kirim ke{" "}
                <span className="text-[#f7f2e7]">{identifier.trim()}</span>.{" "}
                <button onClick={resend} className="text-[#d8e04a]">Resend code</button>
              </p>
              <div className="mt-7"><OtpBoxes value={code} onChange={setCode} error={!!error} /></div>
              {error && <p className="mt-4 text-sm text-danger">{error}</p>}
              {notice && <p className="mt-4 text-sm text-[#eee7d8]/60">{notice}</p>}
              <label className="mt-7 flex cursor-pointer select-none items-center justify-center gap-3">
                <span
                  onClick={(e) => { e.preventDefault(); setRemember((r) => !r); }}
                  className={`flex h-6 w-6 items-center justify-center rounded-md text-sm transition-colors ${remember ? "bg-[#d8e04a] text-[#171a0b]" : "bg-[#f7f2e7]/[0.07] text-transparent"}`}
                >
                  &#10003;
                </span>
                <span className="text-[15px]">Ingat perangkat ini</span>
              </label>
              <button
                onClick={verify}
                disabled={!canVerify}
                className={`target-besar ${sukses ? "denyut-sukses" : ""} mt-8 h-14 w-full rounded-full text-[16px] font-semibold transition-all ${canVerify ? "bg-[#d8e04a] text-[#171a0b] shadow-[0_14px_40px_rgba(216,224,74,.38)] active:scale-[0.99]" : "bg-[#d8e04a]/25 text-[#e7dfcf]/50"}`}
              >
                Berikutnya
              </button>
              <button onClick={back} className="mt-6 text-[15px] text-[#d8e04a]">Coba cara lain</button>
            </>
          ) : (
            <>
              <h2 className="mt-4 text-[26px] font-semibold sm:text-[28px]">Konfirmasikan akun Anda</h2>
              <p className="mx-auto mt-4 max-w-[340px] text-[15px] leading-relaxed text-[#eee7d8]/60">
                Kami mengirim kode ke <span className="text-[#f7f2e7]">{maskId(identifier)}</span>.
                Masukkan kode tersebut untuk mengonfirmasi akun Anda.
              </p>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                onKeyDown={(e) => e.key === "Enter" && canVerify && verify()}
                placeholder="Kode"
                inputMode="numeric"
                autoComplete="one-time-code"
                className={`mt-7 h-14 w-full rounded-full border bg-[#0a0f0b]/70 px-6 text-[17px] tracking-[0.35em] outline-none transition-colors placeholder:tracking-normal placeholder:text-[#e7dfcf]/40 ${error ? "border-danger/70" : "border-[#f7f2e7]/15 focus:border-[#d8e04a]/70"}`}
              />
              {error && <p className="mt-4 text-sm text-danger">{error}</p>}
              {notice && <p className="mt-4 text-sm text-[#eee7d8]/60">{notice}</p>}
              <button
                onClick={verify}
                disabled={!canVerify}
                className={`target-besar ${sukses ? "denyut-sukses" : ""} mt-6 h-14 w-full rounded-full text-[16px] font-semibold transition-all ${canVerify ? "bg-[#d8e04a] text-[#171a0b] shadow-[0_14px_40px_rgba(216,224,74,.38)] active:scale-[0.99]" : "bg-[#d8e04a]/25 text-[#e7dfcf]/50"}`}
              >
                Berikutnya
              </button>
              <button onClick={resend} className="mt-6 text-[15px] text-[#eef0bd]">Kirim ulang kode</button>
            </>
          )}
          {sentCode && (
            <div className="mx-auto mt-10 w-fit rounded-full border border-[#c47b4a]/35 bg-[#10150f]/85 px-4 py-2.5 text-[13px] text-[#eee7d8]/60">
              Demo &mdash; kode Anda:{" "}
              <span className="font-semibold tracking-widest text-[#eef0bd]">{sentCode}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );

  // Merender layar masuk satu kolom penuh khusus HP, tanpa panel split.
  const renderTampilanHp = () => (
    <section className="relative z-10 mx-auto flex min-h-[calc(100dvh-2.75rem)] w-full max-w-[480px] flex-col overflow-hidden bg-[linear-gradient(180deg,rgba(216,224,74,0.05),transparent_42%,rgba(196,123,74,0.04))] px-6 pb-7 pt-7 sm:hidden">
      {/* Cahaya lembut kuning kapur dan tembaga di bagian atas layar HP */}
      <div className="pointer-events-none absolute left-1/2 top-[-190px] h-[370px] w-[580px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(216,224,74,0.17),rgba(196,123,74,0.08)_44%,transparent_72%)] blur-2xl" aria-hidden="true" />
      <header className="relative flex items-center justify-center gap-3">
        {/* Tombol kembali ke beranda di pojok kiri atas layar HP */}
        <button
          onClick={onKembali}
          aria-label="Kembali ke beranda"
          className="absolute left-0 flex h-11 items-center gap-1 rounded-full border border-[#f7f2e7]/12 bg-black/60 px-3.5 text-[13.5px] font-medium backdrop-blur-sm transition active:scale-95"
        >
          &#8592; Kembali
        </button>
        <button onClick={onKembali} aria-label="Kembali ke beranda" className="flex items-center gap-3 transition hover:opacity-85 active:scale-[0.98]">
          <img src="/logo-vity.svg" alt="Logo VITY" width="44" height="44" className="h-11 w-11 drop-shadow-[0_8px_22px_rgba(216,224,74,.35)]" />
          <span className="font-serif text-[30px] font-semibold leading-none tracking-tight">VITY</span>
        </button>
      </header>

      <div
        key={`${mode}-${step}`}
        className={`relative flex flex-1 flex-col ${mode === "daftar" ? "geser-dari-kanan" : "geser-dari-kiri"}`}
      >
        {step === "identitas" ? (
          <>
            <h1 className="mt-14 text-center text-[42px] font-semibold leading-[1.08] tracking-[-0.03em]">
              {mode === "daftar" ? "Buat akunmu" : "Masuk ke akunmu"}
            </h1>
            <p className="mt-3 text-center text-[17px] leading-relaxed text-[#eee7d8]/65">
              {mode === "daftar" ? "Selamat datang!" : "Selamat datang kembali!"}
            </p>

            <div className="mt-12">
              <label htmlFor="identitas-hp" className="text-[16px] font-medium">
                Email atau nomor ponsel
              </label>
              <input
                id="identitas-hp"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitIdentifier()}
                placeholder="Nomor ponsel atau email"
                autoComplete="username"
                className="mt-3 h-14 w-full rounded-2xl border border-[#f7f2e7]/15 bg-[#10150f]/90 px-5 text-[16px] outline-none transition-colors placeholder:text-[#e7dfcf]/40 focus:border-[#d8e04a]/70"
              />
              {error && <p className="mt-3 text-sm leading-relaxed text-danger">{error}</p>}
              <p className="mt-4 text-[13.5px] leading-relaxed text-[#e7dfcf]/55">
                Kode login akan kami kirim ke nomor ponsel atau email Anda.{" "}
                <span className="font-medium text-[#d8e04a]">Pelajari selengkapnya</span>
              </p>
              {sending && (
                <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="progress-slide h-full w-1/3 rounded-full bg-[#d8e04a]" />
                </div>
              )}
            </div>

            <div className="mt-auto pt-12">
              <button
                onClick={submitIdentifier}
                disabled={sending}
                className="target-besar h-14 w-full rounded-full bg-[#d8e04a] text-[16px] font-semibold text-[#171a0b] shadow-[0_14px_40px_rgba(216,224,74,.32)] transition hover:bg-[#e8ef77] active:scale-[0.99] disabled:opacity-60"
              >
                {sending ? "Mengirim kode…" : "Lanjut"}
              </button>
              <button
                onClick={gantiMode}
                className="mt-3 min-h-12 w-full text-center text-[15px] text-[#eee7d8]/70 transition hover:text-[#f7f2e7]"
              >
                {mode === "daftar" ? (
                  <>Sudah punya akun? <span className="font-semibold text-[#d8e04a]">Masuk</span></>
                ) : (
                  <>Belum punya akun? <span className="font-semibold text-[#d8e04a]">Buat akun</span></>
                )}
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              onClick={back}
              aria-label="Kembali"
              className="mt-10 flex h-12 w-12 items-center justify-center rounded-full border border-[#f7f2e7]/12 bg-[#10150f]/90 text-xl leading-none transition-transform active:scale-95"
            >
              &#8592;
            </button>
            <h1 className="mt-8 text-center text-[38px] font-semibold leading-[1.1] tracking-[-0.03em]">
              {step === "otp-login" ? "Masukkan kode Anda" : "Konfirmasikan akun Anda"}
            </h1>
            <p className="mt-4 text-center text-[16px] leading-relaxed text-[#eee7d8]/65">
              {step === "otp-login" ? (
                <>
                  Untuk login, masukkan kode yang kami kirim ke{" "}
                  <span className="text-[#f7f2e7]">{identifier.trim()}</span>.
                </>
              ) : (
                <>
                  Kami mengirim kode ke <span className="text-[#f7f2e7]">{maskId(identifier)}</span>.
                  Masukkan kode tersebut untuk mengonfirmasi akun Anda.
                </>
              )}
            </p>

            {step === "otp-login" ? (
              <>
                <div className="mt-9">
                  <OtpBoxes value={code} onChange={setCode} error={!!error} />
                </div>
                {error && <p className="mt-4 text-sm text-danger">{error}</p>}
                {notice && <p className="mt-4 text-sm text-[#eee7d8]/65">{notice}</p>}
                <label className="mt-8 flex cursor-pointer select-none items-center justify-center gap-3">
                  <span
                    onClick={(e) => { e.preventDefault(); setRemember((r) => !r); }}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sm transition-colors ${remember ? "bg-[#d8e04a] text-[#171a0b]" : "bg-[#f7f2e7]/[0.07] text-transparent"}`}
                  >
                    &#10003;
                  </span>
                  <span className="text-[15px]">Ingat perangkat ini</span>
                </label>
              </>
            ) : (
              <div className="mt-9">
                <label htmlFor="kode-hp" className="text-[16px] font-medium">Kode OTP</label>
                <input
                  id="kode-hp"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  onKeyDown={(e) => e.key === "Enter" && canVerify && verify()}
                  placeholder="Kode"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className={`mt-3 h-14 w-full rounded-2xl border bg-[#10150f]/90 px-5 text-[17px] tracking-[0.35em] outline-none transition-colors placeholder:tracking-normal placeholder:text-[#e7dfcf]/40 ${error ? "border-danger/70" : "border-[#f7f2e7]/15 focus:border-[#d8e04a]/70"}`}
                />
                {error && <p className="mt-4 text-sm text-danger">{error}</p>}
                {notice && <p className="mt-4 text-sm text-[#eee7d8]/65">{notice}</p>}
              </div>
            )}

            {sentCode && (
              <div className="mx-auto mt-8 w-fit rounded-full border border-[#c47b4a]/35 bg-[#10150f]/90 px-4 py-2.5 text-[13px] text-[#eee7d8]/65">
                Demo &mdash; kode Anda:{" "}
                <span className="font-semibold tracking-widest text-[#eef0bd]">{sentCode}</span>
              </div>
            )}

            <div className="mt-auto pt-12">
              <button
                onClick={verify}
                disabled={!canVerify}
                className={`target-besar ${sukses ? "denyut-sukses" : ""} h-14 w-full rounded-full text-[16px] font-semibold transition-all ${canVerify ? "bg-[#d8e04a] text-[#171a0b] shadow-[0_14px_40px_rgba(216,224,74,.32)] active:scale-[0.99]" : "bg-[#d8e04a]/25 text-[#e7dfcf]/50"}`}
              >
                Berikutnya
              </button>
              <div className="mt-3 flex items-center justify-center gap-2">
                <button onClick={resend} className="min-h-12 px-3 text-[15px] font-medium text-[#d8e04a]">
                  Kirim ulang kode
                </button>
                {step === "otp-login" && (
                  <button onClick={back} className="min-h-12 px-3 text-[15px] text-[#eee7d8]/70">
                    Coba cara lain
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );

  return (
    <div className="relative h-full overflow-y-auto overflow-x-hidden bg-[#0a0f0b] text-[#f7f2e7]">
      <Suspense fallback={null}><LatarFinlytic /></Suspense>
      {/* Lapisan peredup agar panel tetap terbaca di depan Bumi */}
      <div className="pointer-events-none absolute inset-0 bg-[#0a0f0b]/90 sm:bg-[#0a0f0b]/55" aria-hidden="true" />
      {/* Vignette radial di tengah agar teks panel tidak bertabrakan dengan titik globe */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_50%_45%,rgba(10,15,11,0.82),rgba(10,15,11,0.45)_58%,transparent_82%)]"
        aria-hidden="true"
      />
      {renderTampilanHp()}
      <div className="relative mx-auto hidden min-h-full w-full max-w-6xl items-center px-8 py-6 sm:flex">
        {/* Split dua sisi di desktop: buat akun sambutan di kiri, masuk formulir di kiri */}
        <div className="relative w-full">
        {/* Tombol kembali ke beranda di pojok kiri atas kartu */}
        <button
          onClick={onKembali}
          className="absolute left-4 top-4 z-10 flex h-11 items-center gap-1.5 rounded-full border border-[#f7f2e7]/12 bg-black/60 px-4 text-[13.5px] font-medium backdrop-blur-sm transition hover:bg-black/75 active:scale-95"
        >
          &#8592; Kembali
        </button>
        <div key={mode} className={`grid w-full ${mode === "daftar" ? "grid-cols-[36%_64%]" : "grid-cols-[64%_36%]"} overflow-hidden rounded-[30px] border border-[#f7f2e7]/10 shadow-[0_30px_90px_rgba(196,123,74,.26)] md:grid-cols-2`}>
          {mode === "daftar" ? <>{panelSambutan}{panelFormulir}</> : <>{panelFormulir}{panelSambutan}</>}
        </div>
        </div>
      </div>
      <p className="relative pb-4 text-center text-[12px] text-[#e7dfcf]/40">Cepet Lancar Dan Plong</p>
    </div>
  );
}
