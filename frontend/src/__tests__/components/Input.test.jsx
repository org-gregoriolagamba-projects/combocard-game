/**
 * Input Component Tests
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Input from '../../components/common/Input';

describe('Input', () => {
  test('renders input with label', () => {
    // Added id to link label and input
    render(<Input label="Username" name="username" id="username-input" />);
    
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
  });

  test('handles value changes', () => {
    const handleChange = vi.fn();
    render(<Input name="test" value="" onChange={handleChange} />);
    
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'new value' } });
    
    expect(handleChange).toHaveBeenCalled();
  });

  test('displays placeholder text', () => {
    render(<Input placeholder="Enter text" name="test" />);
    
    expect(screen.getByPlaceholderText('Enter text')).toBeInTheDocument();
  });

  test('displays error message', () => {
    render(<Input name="test" error="This field is required" />);
    
    expect(screen.getByText('This field is required')).toBeInTheDocument();
  });

  test('applies error styles when error is present', () => {
    render(<Input name="test" error="Error message" />);
    
    const input = screen.getByRole('textbox');
    expect(input).toHaveClass('border-coppe');
  });

  test('is disabled when disabled prop is true', () => {
    render(<Input name="test" disabled />);
    
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  test('renders with type password', () => {
    const { container } = render(<Input name="password" type="password" />);
    
    // Password inputs do not have role="textbox", so we query by selector
    expect(container.querySelector('input[type="password"]')).toBeInTheDocument();
  });

  test('applies custom className', () => {
    render(<Input name="test" className="custom-input" />);
    
    expect(screen.getByRole('textbox')).toHaveClass('custom-input');
  });

  test('renders required indicator when required', () => {
    render(<Input label="Email" name="email" required />);
    
    expect(screen.getByText('*')).toBeInTheDocument();
  });

  test('its label is tied to the field even when no id is given', () => {
    render(<Input label="Importo da aggiungere" type="number" />);

    expect(screen.getByLabelText('Importo da aggiungere')).toBeInTheDocument();
  });

  test('two fields without an id do not share a label', () => {
    render(<><Input label="Crediti richiesti" /><Input label="Numero massimo giocatori" /></>);

    expect(screen.getByLabelText('Crediti richiesti')).not.toBe(screen.getByLabelText('Numero massimo giocatori'));
  });

  test('an error is announced and tied to its field', () => {
    render(<Input label="Giocatori" error="Da 2 a 10 giocatori" />);

    const field = screen.getByLabelText('Giocatori');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Da 2 a 10 giocatori');
    expect(field).toHaveAccessibleDescription('Da 2 a 10 giocatori');
  });

  test('a field without errors is not marked as invalid', () => {
    render(<Input label="Importo" />);

    expect(screen.getByLabelText('Importo')).not.toHaveAttribute('aria-invalid');
  });
});

describe('Input: the password that can be seen', () => {
  const eye = () => screen.getByRole('button', { name: 'Mostra la password' });

  test('a password field has the eye, hidden by default; a field of text does not', () => {
    const { rerender } = render(<Input label="La tua password" type="password" defaultValue="segreta123" />);

    expect(screen.getByLabelText('La tua password')).toHaveAttribute('type', 'password');
    expect(eye()).toHaveAttribute('aria-pressed', 'false');

    rerender(<Input label="Nome" type="text" />);
    expect(screen.queryByRole('button', { name: 'Mostra la password' })).not.toBeInTheDocument();
  });

  test('the eye shows what is written, and shows it hidden again', () => {
    render(<Input label="La tua password" type="password" defaultValue="segreta123" />);

    fireEvent.click(eye());
    expect(screen.getByLabelText('La tua password')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('La tua password')).toHaveValue('segreta123');
    expect(eye()).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(eye());
    expect(screen.getByLabelText('La tua password')).toHaveAttribute('type', 'password');
    expect(eye()).toHaveAttribute('aria-pressed', 'false');
  });

  test('the name of the button is always the same (the state is aria-pressed), and the label of the field is not taken for it', () => {
    render(<Input label="La tua password" type="password" />);

    // The eye is not a second label of the field: getByLabelText finds one field, as before
    expect(screen.getAllByLabelText(/password/i)).toHaveLength(1);
    fireEvent.click(eye());
    expect(screen.getByRole('button', { name: 'Mostra la password' })).toBeInTheDocument();
  });

  test('it is a button of its own: it does not send the form, it is easy to tap and it does not take the focus from the field', () => {
    const onSubmit = vi.fn((e) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Input label="La tua password" type="password" />
      </form>,
    );

    expect(eye()).toHaveAttribute('type', 'button');
    expect(eye().className).toContain('min-h-[44px]');
    expect(eye().className).toContain('min-w-[44px]');
    fireEvent.click(eye());
    expect(onSubmit).not.toHaveBeenCalled();
    // A tap on the eye must not move the cursor out of the field: the press is cancelled
    expect(fireEvent.mouseDown(eye())).toBe(false);
  });

  test('the text does not go under the eye', () => {
    render(<Input label="La tua password" type="password" />);

    expect(screen.getByLabelText('La tua password').className).toContain('pr-14');
  });

  test('the field is hidden again when the form is sent', () => {
    render(
      <form onSubmit={(e) => e.preventDefault()}>
        <Input label="La tua password" type="password" defaultValue="segreta123" />
        <button type="submit">Invia</button>
      </form>,
    );
    fireEvent.click(eye());
    expect(screen.getByLabelText('La tua password')).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Invia' }));

    expect(screen.getByLabelText('La tua password')).toHaveAttribute('type', 'password');
  });

  test('each field has its own eye', () => {
    render(
      <>
        <Input label="Nuova password" type="password" />
        <Input label="Ripeti la password" type="password" />
      </>,
    );

    const [first] = screen.getAllByRole('button', { name: 'Mostra la password' });
    fireEvent.click(first);

    expect(screen.getByLabelText('Nuova password')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Ripeti la password')).toHaveAttribute('type', 'password');
  });

  test('the error and the hint stay where they were', () => {
    render(<Input label="La tua password" type="password" error="Troppo corta" />);

    expect(screen.getByLabelText('La tua password')).toHaveAccessibleDescription('Troppo corta');
    expect(screen.getByRole('alert')).toHaveTextContent('Troppo corta');
  });
});
