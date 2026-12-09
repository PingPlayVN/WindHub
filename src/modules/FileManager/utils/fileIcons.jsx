import { WindFileGlyph, WindFolderGlyph } from '../components/FileGlyphs';

export function getFileIcon(type) {
  if (type === 'folder') return <WindFolderGlyph size="sm" />;
  const cat =
    type === 'image'
      ? 'image'
      : type === 'video'
        ? 'video'
        : type === 'audio'
          ? 'audio'
          : 'document';
  return <WindFileGlyph category={cat} size="sm" />;
}
