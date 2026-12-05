import StudioFloatingWindow from '@/components/os/StudioFloatingWindow';

export default function ToolDialog({
  tool,
  siblings = [],
  onSelectTool,
  onClose,
  onShare,
}) {
  if (!tool) return null;
  const ToolComponent = tool.Component;

  return (
    <StudioFloatingWindow
      open={Boolean(tool)}
      itemId={tool.id}
      title={tool.title}
      categoryLabel={tool.categoryLabel || 'WINDOS TOOL'}
      statusBadge={tool.badge || ''}
      protocolNote={tool.runtimeNote || '100% Client-Side Studio'}
      tags={tool.tags || []}
      emblem={tool.emblem || 'casio'}
      accent={tool.accent || 'orange'}
      maxWidthClass="max-w-6xl"
      siblings={siblings}
      onSelectSibling={onSelectTool}
      onShare={onShare ? () => onShare(tool) : undefined}
      onClose={onClose}
      loadingLabel={`Đang khởi tạo ${tool.title}...`}
    >
      {ToolComponent ? <ToolComponent /> : null}
    </StudioFloatingWindow>
  );
}
