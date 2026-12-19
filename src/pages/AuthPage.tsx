import { useState } from "react";
import { FaEye, FaEyeSlash, FaFacebook, FaLinkedin } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";

type Mode = "signin" | "signup";
type Props = {
  onSubmit?: (mode: Mode, data: Record<string, string>) => void;
  onSocial?: (provider: string) => void;
};

const styles = `
@import url("https://fonts.googleapis.com/css2?family=Great+Vibes&family=Playfair+Display:wght@400;600;700&display=swap");
.oa{font-family:"Playfair Display",Georgia,serif}
.oa{min-height:100vh;display:grid;place-content:center;color:var(--tx);background:linear-gradient(135deg,#fff7ed 0%,#fed7aa 50%,#fdba74 100%)}
.oa-card{position:relative;width:min(1040px,94vw);height:620px;overflow:hidden;background:var(--card);border:1px solid var(--bd);border-radius:12px}
.oa-card form{position:absolute;top:0;left:50%;width:50%;height:100%;box-sizing:border-box;padding:0 48px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:12px;background:var(--card)}
.oa-card h2{margin:0;font-family:"Great Vibes",cursive;font-weight:400;font-size:3.2rem;line-height:1.2;color:var(--ot)}
.oa-card input{font:inherit;width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid var(--bd);border-radius:10px;background:var(--bg);color:var(--tx)}
.oa-btn{font:inherit;margin-top:20px;font-weight:700;padding:12px 46px;border-radius:30px;border:1px solid #fff;background:linear-gradient(135deg,#f97316,#ea580c 45%,#b83a08);color:#fff;cursor:pointer}
.oa-social{display:flex;gap:10px;margin-top:20px;margin-bottom:20px}
.oa-social button{width:40px;height:40px;border-radius:50%;border:1px solid var(--bd);background:var(--card);color:var(--tx);font-weight:700;cursor:pointer;display:grid;place-items:center;padding:0}
.oa-card a{color:var(--mu);font-size:.9rem;margin-top:20px}
.oa-pass{position:relative;width:100%}
.oa-card .oa-pass input{padding-right:48px}
.oa-eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);display:grid;place-items:center;width:36px;height:36px;border:0;background:none;color:var(--mu);cursor:pointer}
.oa-up{display:none !important}
.up .oa-in{display:none !important}
.up .oa-up{display:flex !important}
.oa-panel{position:absolute;top:0;left:0;width:50%;height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:14px;padding:0 40px;box-sizing:border-box;text-align:center;color:#fff;background:linear-gradient(135deg,#f97316,#ea580c 45%,#b83a08);z-index:2}
.oa-switch{display:none}
@media(max-width:640px){
.oa-panel{display:none}
.oa-card{height:580px}
.oa-card form{width:100%;padding:0 24px}
.oa-switch{display:block;border:0;background:none;color:var(--ot);font:inherit;cursor:pointer}
}
`;

export default function AuthPage({ onSubmit, onSocial }: Props) {
  const [mode, setMode] = useState<Mode>("signin");
  const [show, setShow] = useState(false);
  const up = mode === "signup";
  const flip = () => {
    setShow(false);
    setMode(up ? "signin" : "signup");
  };

  const renderForm = (kind: Mode) => (
    <form
      className={kind === "signin" ? "oa-in" : "oa-up"}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(
          kind,
          Object.fromEntries(new FormData(e.currentTarget)) as Record<
            string,
            string
          >,
        );
      }}
    >
      <h2>{kind === "signin" ? "Sign in" : "Create account"}</h2>
      <div className="oa-social">
        {[
          { name: "Facebook", Icon: FaFacebook, color: "#1877f2" },
          { name: "Google", Icon: FcGoogle },
          { name: "LinkedIn", Icon: FaLinkedin, color: "#0a66c2" },
        ].map(({ name, Icon, color }) => (
          <button
            key={name}
            type="button"
            aria-label={`Continue with ${name}`}
            onClick={() => onSocial?.(name)}
          >
            <Icon size={20} color={color} />
          </button>
        ))}
      </div>
      {kind === "signup" && (
        <input
          name="name"
          required
          placeholder="Name"
          aria-label="Name"
          autoComplete="name"
        />
      )}
      <input
        name="email"
        type="email"
        required
        placeholder="Email"
        aria-label="Email"
        autoComplete="email"
      />
      <div className="oa-pass">
        <input
          name="password"
          type={show ? "text" : "password"}
          required
          placeholder="Password"
          aria-label="Password"
          minLength={kind === "signup" ? 8 : undefined}
          autoComplete={kind === "signup" ? "new-password" : "current-password"}
        />
        <button
          className="oa-eye"
          type="button"
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => setShow(!show)}
        >
          {show ? <FaEyeSlash size={18} /> : <FaEye size={18} />}
        </button>
      </div>
      {kind === "signin" && (
        <a href="/forgot-password">Forgot your password?</a>
      )}
      <button className="oa-btn" type="submit">
        {kind === "signin" ? "Sign in" : "Sign up"}
      </button>
      <button className="oa-switch" type="button" onClick={flip}>
        {kind === "signin" ? "New here? Sign up" : "Have an account? Sign in"}
      </button>
    </form>
  );

  return (
    <div className={up ? "oa up" : "oa"}>
      <style>{styles}</style>
      <div className="oa-card">
        {renderForm("signin")}
        {renderForm("signup")}
        <div className="oa-panel">
          <h2 style={{ color: "#fff" }}>
            {up ? "Welcome back!" : "Hello, friend!"}
          </h2>
          <p>
            {up
              ? "Sign in to pick up where you left off."
              : "Create an account to get started."}
          </p>
          <button
            className="oa-btn"
            type="button"
            style={{ background: "transparent" }}
            onClick={flip}
          >
            {up ? "Sign in" : "Sign up"}
          </button>
        </div>
      </div>
    </div>
  );
}
