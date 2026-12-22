import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import 'app_scope.dart';
import 'document_picker.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

String documentTypeLabel(AppLocalizations l, String? code) => switch (code) {
  'NATIONAL_ID' => l.docType_NATIONAL_ID,
  'PASSPORT' => l.docType_PASSPORT,
  'WORK_PERMIT' => l.docType_WORK_PERMIT,
  'HEALTH_CERTIFICATE' => l.docType_HEALTH_CERTIFICATE,
  'FOOD_SAFETY_CERTIFICATE' => l.docType_FOOD_SAFETY_CERTIFICATE,
  'CONTRACT' => l.docType_CONTRACT,
  'INSURANCE_FORM' => l.docType_INSURANCE_FORM,
  'MEDICAL_CERTIFICATE' => l.docType_MEDICAL_CERTIFICATE,
  'BIRTH_CERTIFICATE' => l.docType_BIRTH_CERTIFICATE,
  'EDUCATION_CERTIFICATE' => l.docType_EDUCATION_CERTIFICATE,
  'MILITARY_STATUS' => l.docType_MILITARY_STATUS,
  'CRIMINAL_RECORD' => l.docType_CRIMINAL_RECORD,
  'PERSONAL_PHOTOS' => l.docType_PERSONAL_PHOTOS,
  'WORK_STUB' => l.docType_WORK_STUB,
  'INSURANCE_PRINT' => l.docType_INSURANCE_PRINT,
  'SKILL_CERTIFICATE' => l.docType_SKILL_CERTIFICATE,
  _ => l.docType_OTHER,
};

String documentStatusLabel(AppLocalizations l, String? code) => switch (code) {
  'VALID' => l.docStatus_VALID,
  'EXPIRED' => l.docStatus_EXPIRED,
  'MISSING' => l.docStatus_MISSING,
  'REJECTED' => l.docStatus_REJECTED,
  _ => l.docStatus_PENDING_REVIEW,
};

Color documentStatusColor(BuildContext context, String? code) => switch (code) {
  'VALID' => approvedColor(context),
  'EXPIRED' || 'MISSING' || 'REJECTED' => Theme.of(context).colorScheme.error,
  _ => pendingColor(context),
};

/// The employee's own documents: see their status and upload scans.
class MyDocumentsScreen extends StatefulWidget {
  const MyDocumentsScreen({super.key});

  @override
  State<MyDocumentsScreen> createState() => _MyDocumentsScreenState();
}

class _MyDocumentsScreenState extends State<MyDocumentsScreen> {
  Future<Map<String, dynamic>>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.client.get('/api/mobile/documents');
  }

  Future<void> _reload() async {
    final next = AppScope.of(context).api.client.get('/api/mobile/documents');
    setState(() => _future = next);
    await next;
  }

  Future<void> _upload({String? documentId, String? type}) async {
    final done = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) =>
            UploadDocumentScreen(documentId: documentId, fixedType: type),
      ),
    );
    if (done == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AppLocalizations.of(context).docUploaded)),
      );
      await _reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    return Scaffold(
      appBar: AppBar(title: Text(l.myDocumentsTitle)),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('docs.add'),
        onPressed: () => _upload(),
        icon: const Icon(Icons.upload_file),
        label: Text(l.myDocumentsAdd),
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Center(child: Text(errorMessage(l, snapshot.error!)));
          }
          final data = snapshot.data;
          if (data == null) {
            return const Center(child: CircularProgressIndicator());
          }
          final docs = (data['documents'] as List? ?? [])
              .whereType<Map<String, dynamic>>()
              .toList();
          if (docs.isEmpty) {
            return Center(
              child: EmptyState(
                icon: Icons.folder_open_outlined,
                message: l.myDocumentsEmpty,
              ),
            );
          }
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(
              padding: pagePadding(context).copyWith(bottom: 96),
              children: [
                for (final doc in docs)
                  Padding(
                    padding: const EdgeInsets.only(bottom: Gap.s),
                    child: SurfaceCard(
                      child: Padding(
                        padding: const EdgeInsets.all(Gap.m),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Row(
                              children: [
                                const Icon(Icons.description_outlined),
                                const SizedBox(width: Gap.s),
                                Expanded(
                                  child: Text(
                                    (doc['customName'] as String?) ??
                                        documentTypeLabel(
                                          l,
                                          doc['type'] as String?,
                                        ),
                                    style: Theme.of(
                                      context,
                                    ).textTheme.titleMedium,
                                  ),
                                ),
                                StatusChip(
                                  label: documentStatusLabel(
                                    l,
                                    doc['status'] as String?,
                                  ),
                                  color: documentStatusColor(
                                    context,
                                    doc['status'] as String?,
                                  ),
                                ),
                              ],
                            ),
                            if (doc['expiryDate'] is String) ...[
                              const SizedBox(height: Gap.xs),
                              Text(
                                l.docExpires(
                                  formatDate(
                                    locale,
                                    DateTime.tryParse(
                                      doc['expiryDate'] as String,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                            const SizedBox(height: Gap.s),
                            Wrap(
                              spacing: Gap.s,
                              children: [
                                if (doc['file'] is Map)
                                  TextButton.icon(
                                    onPressed: () => showDocument(
                                      context,
                                      (doc['file'] as Map)['id'] as String,
                                      (doc['file'] as Map)['mimeType']
                                              as String? ??
                                          '',
                                    ),
                                    icon: const Icon(Icons.attach_file),
                                    label: Text(l.docView),
                                  ),
                                if (doc['canUpload'] == true)
                                  OutlinedButton.icon(
                                    key: Key('docs.upload.${doc['id']}'),
                                    onPressed: () => _upload(
                                      documentId: doc['id'] as String,
                                      type: doc['type'] as String?,
                                    ),
                                    icon: const Icon(Icons.upload_file),
                                    label: Text(
                                      doc['file'] is Map
                                          ? l.myDocumentsReupload
                                          : l.myDocumentsUpload,
                                    ),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Upload a new document, or a scan for one HR already listed.
class UploadDocumentScreen extends StatefulWidget {
  const UploadDocumentScreen({super.key, this.documentId, this.fixedType});

  final String? documentId;
  final String? fixedType;

  @override
  State<UploadDocumentScreen> createState() => _UploadDocumentScreenState();
}

class _UploadDocumentScreenState extends State<UploadDocumentScreen> {
  final _number = TextEditingController();
  late String? _type = widget.fixedType;

  /// Egyptian hiring documents and any this company added, from the server.
  Future<List<Map<String, dynamic>>>? _choices;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _choices ??= AppScope.of(context).api.client
        .get('/api/mobile/documents')
        .then(
          (json) => (json['choices'] as List? ?? const [])
              .whereType<Map<String, dynamic>>()
              .toList(),
        );
  }

  DateTime? _expiry;
  PickedDocument? _file;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _number.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final l = AppLocalizations.of(context);
    final file = _file;
    if (widget.documentId == null && _type == null) {
      setState(() => _error = l.docChooseType);
      return;
    }
    if (file == null) {
      setState(() => _error = l.docChooseFile);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ApiClient client = AppScope.of(context).api.client;
      await client.postMultipart(
        '/api/mobile/documents',
        {
          if (widget.documentId != null) 'documentId': widget.documentId!,
          if (widget.documentId == null) 'documentType': _type!,
          if (_number.text.trim().isNotEmpty)
            'documentNumber': _number.text.trim(),
          if (_expiry != null)
            'expiryDate':
                '${_expiry!.year.toString().padLeft(4, '0')}-'
                '${_expiry!.month.toString().padLeft(2, '0')}-'
                '${_expiry!.day.toString().padLeft(2, '0')}',
        },
        fileField: 'document',
        fileBytes: file.bytes,
        fileName: file.name,
      );
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = errorMessage(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    return Scaffold(
      appBar: AppBar(title: Text(l.myDocumentsAdd)),
      body: SafeArea(
        child: ListView(
          padding: pagePadding(context, top: Gap.xl),
          children: [
            if (widget.documentId == null)
              FutureBuilder<List<Map<String, dynamic>>>(
                future: _choices,
                builder: (context, snapshot) {
                  final arabic =
                      Localizations.localeOf(context).languageCode == 'ar';
                  if (snapshot.hasError) {
                    return ErrorBanner(
                      message: errorMessage(l, snapshot.error!),
                    );
                  }
                  return DropdownButtonFormField<String>(
                    key: const Key('docs.type'),
                    initialValue: _type,
                    isExpanded: true,
                    decoration: InputDecoration(labelText: l.docTypeLabel),
                    items: [
                      for (final choice in snapshot.data ?? const [])
                        DropdownMenuItem(
                          value: choice['value'] as String,
                          child: Text(
                            choice[arabic ? 'ar' : 'en'] as String? ?? '',
                          ),
                        ),
                    ],
                    onChanged: (value) => setState(() => _type = value),
                  );
                },
              ),
            const SizedBox(height: Gap.l),
            TextField(
              key: const Key('docs.number'),
              controller: _number,
              maxLength: 60,
              decoration: InputDecoration(labelText: l.docNumberLabel),
            ),
            OutlinedButton.icon(
              key: const Key('docs.expiry'),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(52),
              ),
              onPressed: () async {
                final now = DateUtils.dateOnly(DateTime.now());
                final picked = await showDatePicker(
                  context: context,
                  firstDate: now.subtract(const Duration(days: 30)),
                  lastDate: now.add(const Duration(days: 3650)),
                  initialDate: _expiry ?? now.add(const Duration(days: 365)),
                );
                if (picked != null) setState(() => _expiry = picked);
              },
              icon: const Icon(Icons.event_outlined),
              label: Text(
                _expiry == null
                    ? l.docExpiryLabel
                    : l.docExpires(formatDate(locale, _expiry)),
              ),
            ),
            const SizedBox(height: Gap.l),
            DocumentPickerCard(
              key: const Key('docs.file'),
              required: true,
              title: l.docFileTitle,
              value: _file,
              onChanged: (file) => setState(() {
                _file = file;
                _error = null;
              }),
              onError: (message) => setState(() => _error = message),
            ),
            if (_error != null) ...[
              const SizedBox(height: Gap.s),
              ErrorBanner(message: _error!),
            ],
            const SizedBox(height: Gap.l),
            BigButton(
              key: const Key('docs.submit'),
              label: l.submit,
              icon: Icons.send,
              busy: _busy,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}
