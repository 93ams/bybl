import React from 'react';
import { render, fireEvent, waitFor, screen } from '@testing-library/react-native';
import App from '../App';
import { Alert } from 'react-native';

beforeEach(() => {
  if (global.resetTestDb) {
    global.resetTestDb();
  }
  globalThis.fetch = jest.fn();
  jest.spyOn(Alert, 'alert').mockImplementation((title, msg, buttons) => {
    // Auto-confirm alerts (e.g. "Confirm Return")
    const confirmBtn = buttons?.find(b => b.text === 'Confirm');
    if (confirmBtn && confirmBtn.onPress) {
      confirmBtn.onPress();
    }
  });
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('App End-to-End Flow', () => {
  it('should complete the full book scanning, saving, and lending flow via barcode scan mock', async () => {
    await render(<App />);

    expect(await screen.findByText('No Books Found')).toBeTruthy();

    // Open scanner screen
    fireEvent.press(screen.getByTestId('add-button'));
    fireEvent.press(await screen.findByTestId('scan-button'));

    expect(await screen.findByTestId('mock-camera-view')).toBeTruthy();

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: jest.fn().mockResolvedValue({
        items: [{
          volumeInfo: {
            title: 'E2E Test Book',
            authors: ['E2E Author'],
            imageLinks: {
              thumbnail: 'https://example.com/cover.jpg'
            }
          }
        }]
      })
    });

    (global as any).triggerBarcodeScan('1234567890');

    expect(await screen.findByDisplayValue('E2E Test Book')).toBeTruthy();
    expect(await screen.findByDisplayValue('E2E Author')).toBeTruthy();

    fireEvent.press(screen.getByTestId('save-book-button'));

    // Wait for list card to render
    expect(await screen.findByTestId('book-card-test-uuid-v4-0000-0000')).toBeTruthy();

    // Navigate to details
    fireEvent.press(screen.getByTestId('book-card-test-uuid-v4-0000-0000'));
    expect(await screen.findByTestId('lend-book-button')).toBeTruthy();

    fireEvent.press(screen.getByTestId('lend-book-button'));
    
    expect(await screen.findByText("Specify who is borrowing this book and when.")).toBeTruthy();
    
    fireEvent.press(screen.getByTestId('select-contact-button'));
    fireEvent.changeText(await screen.findByPlaceholderText('Search by name...'), 'Alice');
    fireEvent.press(await screen.findByText('Create new contact: "Alice"'));
    
    expect(await screen.findByText('👤 Contact: Alice')).toBeTruthy();
    fireEvent.press(screen.getByTestId('modal-confirm-button'));

    expect(await screen.findByText('LENT')).toBeTruthy();
    expect(screen.getByText('Alice')).toBeTruthy();

    fireEvent.press(screen.getByTestId('return-book-button'));

    expect(await screen.findByText("When was this book returned?")).toBeTruthy();
    fireEvent.press(screen.getByTestId('modal-confirm-return'));

    expect(await screen.findByText('AVAILABLE')).toBeTruthy();
    expect(screen.queryByText('Alice')).toBeNull();
  });

  it('should complete the full book flow using the manual ISBN entry fallback', async () => {
    await render(<App />);

    expect(await screen.findByText('No Books Found')).toBeTruthy();

    // Open manual ISBN input modal
    fireEvent.press(screen.getByTestId('add-button'));
    fireEvent.press(await screen.findByTestId('isbn-button'));

    expect(await screen.findByTestId('manual-isbn-input')).toBeTruthy();

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: jest.fn().mockResolvedValue({
        items: [{
          volumeInfo: {
            title: 'Manual ISBN Book',
            authors: ['Manual Author'],
            imageLinks: {
              thumbnail: 'https://example.com/cover2.jpg'
            }
          }
        }]
      })
    });

    // Enter ISBN manually
    fireEvent.changeText(screen.getByTestId('manual-isbn-input'), '9780132350884');
    
    // Wait for state change to be reflected in input value
    await waitFor(() => {
      expect(screen.getByTestId('manual-isbn-input').props.value).toBe('9780132350884');
    });

    // Press Search submit button
    fireEvent.press(screen.getByTestId('manual-isbn-submit'));

    // Wait for the metadata screen
    expect(await screen.findByDisplayValue('Manual ISBN Book')).toBeTruthy();
    expect(await screen.findByDisplayValue('Manual Author')).toBeTruthy();

    fireEvent.press(screen.getByTestId('save-book-button'));

    expect(await screen.findByTestId('book-card-test-uuid-v4-0000-0000')).toBeTruthy();
  });
});
