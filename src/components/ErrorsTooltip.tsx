interface Props {
  errorsString: string;
}

function ErrorsTooltip({ errorsString }: Props) {
  const errors = JSON.parse(errorsString) as string[];

  return (
    <div>
      <strong>Errors recorded</strong>
      <ul className="error-list">
        {errors.map((error) => (
          <li key={error}>{error}</li>
        ))}
      </ul>
    </div>
  );
}

export default ErrorsTooltip;
