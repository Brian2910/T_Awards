interface Props {
  src?: string | null;
  name: string;
  className?: string;
}

export default function Avatar({ src, name, className }: Props) {
  const classes = className ?? "ranking-avatar";

  if (src) {
    return <img src={src} alt={name} className={classes} />;
  }

  return (
    <span className={`${classes} ranking-avatar-placeholder`} aria-label={name}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
