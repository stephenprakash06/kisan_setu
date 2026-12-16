const styles = {
  primary: 'bg-primary text-white',
  secondary: 'bg-white text-primary border border-primary',
}

export default function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={`min-h-11 rounded-lg px-4 text-sm font-medium disabled:opacity-50 ${styles[variant]} ${className}`}
      {...props}
    />
  )
}
