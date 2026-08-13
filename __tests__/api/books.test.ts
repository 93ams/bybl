import { fetchBookByISBN } from '../../src/api/books';

describe('fetchBookByISBN', () => {
  beforeEach(() => {
    globalThis.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('should map API response to BookPreview', async () => {
    const mockApiResponse = {
      items: [
        {
          volumeInfo: {
            title: 'Mock Book',
            authors: ['Author 1'],
            imageLinks: {
              thumbnail: 'http://example.com/cover.jpg'
            }
          }
        }
      ]
    };

    (globalThis.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(mockApiResponse)
    });

    const result = await fetchBookByISBN('1234567890');
    expect(result).toEqual({
      isbn: '1234567890',
      title: 'Mock Book',
      authors: ['Author 1'],
      coverUrl: 'https://example.com/cover.jpg'
    });
    
    expect(globalThis.fetch).toHaveBeenCalledWith('https://www.googleapis.com/books/v1/volumes?q=isbn:1234567890');
  });

  it('should return null if no items found', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ totalItems: 0 })
    });

    const result = await fetchBookByISBN('1234567890');
    expect(result).toBeNull();
  });
});
