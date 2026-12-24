import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:image_picker/image_picker.dart';

import '../../l10n/app_localizations.dart';
import 'app_scope.dart';
import 'messages.dart';
import 'theme.dart';

/// A picked supporting document (photo or PDF).
typedef PickedDocument = ({List<int> bytes, String name});

const _maxBytes = 4 * 1024 * 1024;

/// Card to attach a photo (camera or gallery) or a PDF to a request.
class DocumentPickerCard extends StatelessWidget {
  const DocumentPickerCard({
    super.key,
    required this.required,
    required this.value,
    required this.onChanged,
    required this.onError,
    this.title,
  });

  /// Heading; defaults to the medical-certificate wording.
  final String? title;
  final bool required;
  final PickedDocument? value;
  final ValueChanged<PickedDocument?> onChanged;
  final ValueChanged<String> onError;

  Future<void> _photo(BuildContext context, ImageSource source) async {
    final l = AppLocalizations.of(context);
    final file = await ImagePicker().pickImage(
      source: source,
      maxWidth: 2000,
      maxHeight: 2000,
      imageQuality: 80,
    );
    if (file == null) return;
    final bytes = await file.readAsBytes();
    if (bytes.length > _maxBytes) return onError(l.docTooLarge);
    onChanged((bytes: bytes, name: file.name));
  }

  Future<void> _pdf(BuildContext context) async {
    final l = AppLocalizations.of(context);
    final files = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf'],
    );
    final file = files.singleOrNull;
    if (file == null) return;
    final bytes = await file.readAsBytes();
    if (bytes.length > _maxBytes) return onError(l.docTooLarge);
    onChanged((bytes: bytes, name: file.name));
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final scheme = Theme.of(context).colorScheme;
    final picked = value;
    final warn = required && picked == null;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.m),
        border: Border.all(
          color: warn ? BrandTheme.of(context).warning : scheme.outlineVariant,
        ),
        color: scheme.surfaceContainerLow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(Icons.attach_file, size: 20, color: scheme.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  title ?? (required ? l.docRequiredTitle : l.docOptionalTitle),
                  style: Theme.of(context).textTheme.titleSmall,
                ),
              ),
            ],
          ),
          if (required && title == null) ...[
            const SizedBox(height: 4),
            Text(
              l.docRequiredHint,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
          const SizedBox(height: Gap.m),
          if (picked != null)
            Row(
              children: [
                Icon(
                  picked.name.toLowerCase().endsWith('.pdf')
                      ? Icons.picture_as_pdf
                      : Icons.image_outlined,
                  color: BrandTheme.of(context).success,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    '${l.docAttached}${l.comma}${picked.name}',
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                TextButton(
                  key: const Key('doc.remove'),
                  onPressed: () => onChanged(null),
                  child: Text(l.docRemove),
                ),
              ],
            )
          else
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                  key: const Key('doc.camera'),
                  onPressed: () => _photo(context, ImageSource.camera),
                  icon: const Icon(Icons.photo_camera_outlined),
                  label: Text(l.docTakePhoto),
                ),
                OutlinedButton.icon(
                  key: const Key('doc.gallery'),
                  onPressed: () => _photo(context, ImageSource.gallery),
                  icon: const Icon(Icons.photo_library_outlined),
                  label: Text(l.docFromGallery),
                ),
                OutlinedButton.icon(
                  key: const Key('doc.pdf'),
                  onPressed: () => _pdf(context),
                  icon: const Icon(Icons.picture_as_pdf_outlined),
                  label: Text(l.docPdf),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

/// Opens an uploaded document the user may view: photos in a zoomable
/// viewer, PDFs in the phone's PDF viewer or browser.
Future<void> showDocument(
  BuildContext context,
  String id,
  String mimeType,
) async {
  final l = AppLocalizations.of(context);
  final messenger = ScaffoldMessenger.of(context);
  if (mimeType == 'application/pdf') {
    // PDFs open in the phone's own viewer through a ten-minute link.
    try {
      final link = await AppScope.of(
        context,
      ).api.client.get('/api/mobile/attachments/$id/link');
      final opened = await launchUrl(
        Uri.parse(link['url'] as String),
        mode: LaunchMode.externalApplication,
        // On an iPhone a new window opened after a wait is blocked.
        webOnlyWindowName: '_self',
      );
      if (!opened) throw const FormatException('launch');
    } on Object {
      messenger.showSnackBar(SnackBar(content: Text(l.docPdfFailed)));
    }
    return;
  }
  final api = AppScope.of(context).api;
  await showDialog<void>(
    context: context,
    builder: (context) => Dialog.fullscreen(
      child: Scaffold(
        appBar: AppBar(title: Text(l.docView)),
        body: FutureBuilder(
          future: api.attachment(id),
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return Center(child: Text(errorMessage(l, snapshot.error!)));
            }
            final data = snapshot.data;
            if (data == null) {
              return const Center(child: CircularProgressIndicator());
            }
            return InteractiveViewer(
              maxScale: 6,
              child: Center(
                child: Image.memory(Uint8List.fromList(data.bytes)),
              ),
            );
          },
        ),
      ),
    ),
  );
}
