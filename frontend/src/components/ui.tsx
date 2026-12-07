import type { ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";

export function Logo({ inverse = false, to = "/" }: { inverse?: boolean; to?: string }) {
  return (
    <Link to={to} className="logo" aria-label="CareGo home">
      <img
        src="/Logo.png"
        alt="CareGo"
        className={inverse ? "logo-image inverse" : "logo-image"}
      />
    </Link>
  );
}

export function Button({
  to,
  children,
  variant = "primary",
  type,
  onClick,
  loading = false,
  disabled = false,
}: {
  to?: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  type?: "button" | "submit";
  onClick?: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const className = `button button-${variant}`;
  if (to)
    return (
      <Link className={className} to={to}>
        {children}
        <ArrowRight size={16} />
      </Link>
    );
  return (
    <button
      className={className}
      type={type || "button"}
      onClick={onClick}
      disabled={disabled || loading}
    >
      {loading ? <LoaderCircle className="spin" size={17} /> : children}
    </button>
  );
}

export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  copy,
  align = "left",
}: {
  eyebrow?: string;
  title: string;
  copy?: string;
  align?: "left" | "center";
}) {
  return (
    <div className={`section-title ${align === "center" ? "text-center" : ""}`}>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2>{title}</h2>
      {copy && <p>{copy}</p>}
    </div>
  );
}

export function Status({
  children,
  tone = "teal",
}: {
  children: ReactNode;
  tone?: "teal" | "orange" | "grey";
}) {
  return <span className={`status status-${tone}`}>{children}</span>;
}

export function PageIntro({
  eyebrow,
  title,
  copy,
  children,
}: {
  eyebrow?: string;
  title: string;
  copy: string;
  children?: ReactNode;
}) {
  return (
    <section className="page-intro">
      <div className="container">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{copy}</p>
        {children}
      </div>
    </section>
  );
}

export function EmptyState({ title, copy }: { title: string; copy: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">+</div>
      <h3>{title}</h3>
      <p>{copy}</p>
    </div>
  );
}
