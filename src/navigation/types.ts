export type RootStackParamList = {
  Home: undefined;
  Scanner: undefined;
  MetadataSelection: { isbn: string; skipFetch?: boolean; bypassCache?: boolean };
  ManualAdd: { initialIsbn?: string } | undefined;
  BookDetail: { aggregateId: string };
  ContactList: undefined;
  ContactProfile: { contactId: string };
  ContactCategoryList: undefined;
  Authors: undefined;
  AuthorDetail: { authorId: string };
  RatingMetrics: undefined;
  ToRead: undefined;
  Statistics: undefined;
  Badges: undefined;
};
