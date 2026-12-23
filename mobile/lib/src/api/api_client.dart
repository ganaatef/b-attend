import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import 'saved_answers.dart';

/// An error answered by the B-Attend API, or a transport failure.
///
/// [code] is the server's `error` field (e.g. `INVALID_CREDENTIALS`), or
/// [ApiException.networkError] when the server could not be reached.
class ApiException implements Exception {
  ApiException(this.code, {this.statusCode, this.message, this.body});

  static const String networkError = 'NETWORK_ERROR';

  /// Asked for a saved answer that is not there (see SavedAnswers).
  static const String notSaved = 'NOT_SAVED';
  static const String invalidResponse = 'INVALID_RESPONSE';

  final String code;
  final int? statusCode;
  final String? message;
  final Map<String, dynamic>? body;

  bool get isNetworkError => code == networkError;
  bool get isUnauthorized => statusCode == 401;

  @override
  String toString() => 'ApiException($code, status: $statusCode)';
}

typedef TokenReader = Future<String?> Function();

/// Thin JSON client for `/api/mobile/**`.
class ApiClient {
  ApiClient({
    required this.baseUrl,
    required http.Client httpClient,
    required this.tokenReader,
    this.timeout = const Duration(seconds: 25),
    this.deviceHeaders = const {},
    this.saved,
  }) : _http = httpClient;

  final String baseUrl;
  final TokenReader tokenReader;
  final Duration timeout;

  /// Says which phone is asking (see DeviceIdentity).
  final Map<String, String> deviceHeaders;
  final http.Client _http;

  /// Last answers, for pages that open before the server replies.
  final SavedAnswers? saved;

  /// Called whenever an authenticated request is answered with 401, so the
  /// app can drop the stored session and return to the login screen.
  void Function()? onUnauthorized;

  Uri _uri(String path, [Map<String, String>? query]) {
    final uri = Uri.parse('$baseUrl$path');
    return query == null || query.isEmpty
        ? uri
        : uri.replace(queryParameters: query);
  }

  Future<Map<String, String>> _headers({required bool auth}) async {
    final headers = <String, String>{
      'accept': 'application/json',
      'content-type': 'application/json',
      'user-agent': 'B-Attend Staff (Flutter)',
      ...deviceHeaders,
    };
    if (auth) {
      final token = await tokenReader();
      if (token == null || token.isEmpty) {
        throw ApiException('UNAUTHORIZED', statusCode: 401);
      }
      headers['authorization'] = 'Bearer $token';
    }
    return headers;
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, String>? query,
    bool auth = true,
  }) async {
    final uri = _uri(path, query);
    final key = uri.hasQuery ? '${uri.path}?${uri.query}' : uri.path;
    if (savedAnswersOnly) {
      final answer = saved?.read(key);
      if (answer == null) throw ApiException(ApiException.notSaved);
      return answer;
    }
    return _send(
      () async => _http.get(uri, headers: await _headers(auth: auth)),
      auth: auth,
      onBody: auth ? (body) => saved?.put(key, body) : null,
    );
  }

  Future<Map<String, dynamic>> post(
    String path,
    Map<String, dynamic> body, {
    bool auth = true,
  }) async {
    return _send(
      () async => _http.post(
        _uri(path),
        headers: await _headers(auth: auth),
        body: jsonEncode(body),
      ),
      auth: auth,
    );
  }

  /// Multipart POST: [fields] plus one file under [fileField].
  Future<Map<String, dynamic>> postMultipart(
    String path,
    Map<String, String> fields, {
    required String fileField,
    required List<int> fileBytes,
    required String fileName,
  }) async {
    return _send(() async {
      final headers = await _headers(auth: true)
        ..remove('content-type');
      final request = http.MultipartRequest('POST', _uri(path))
        ..headers.addAll(headers)
        ..fields.addAll(fields)
        ..files.add(
          http.MultipartFile.fromBytes(
            fileField,
            fileBytes,
            filename: fileName,
          ),
        );
      return http.Response.fromStream(await _http.send(request));
    }, auth: true);
  }

  /// Multipart POST: [fields] plus several files, all under [fileField].
  Future<Map<String, dynamic>> postMultipartFiles(
    String path,
    Map<String, String> fields, {
    required String fileField,
    required List<({List<int> bytes, String name})> files,
  }) async {
    return _send(() async {
      final headers = await _headers(auth: true)
        ..remove('content-type');
      final request = http.MultipartRequest('POST', _uri(path))
        ..headers.addAll(headers)
        ..fields.addAll(fields);
      for (final file in files) {
        request.files.add(
          http.MultipartFile.fromBytes(
            fileField,
            file.bytes,
            filename: file.name,
          ),
        );
      }
      return http.Response.fromStream(await _http.send(request));
    }, auth: true);
  }

  /// Raw bytes of an authenticated GET (images, PDFs).
  Future<({List<int> bytes, String contentType})> getBytes(String path) async {
    http.Response response;
    try {
      response = await _http
          .get(_uri(path), headers: await _headers(auth: true))
          .timeout(timeout);
    } on SocketException {
      throw ApiException(ApiException.networkError);
    } on TimeoutException {
      throw ApiException(ApiException.networkError);
    } on http.ClientException {
      throw ApiException(ApiException.networkError);
    }
    if (response.statusCode == 401) onUnauthorized?.call();
    if (response.statusCode != 200) {
      throw ApiException(
        'HTTP_${response.statusCode}',
        statusCode: response.statusCode,
      );
    }
    return (
      bytes: response.bodyBytes,
      contentType: response.headers['content-type'] ?? '',
    );
  }

  Future<Map<String, dynamic>> delete(String path) async {
    return _send(
      () async => _http.delete(_uri(path), headers: await _headers(auth: true)),
      auth: true,
    );
  }

  Future<Map<String, dynamic>> _send(
    Future<http.Response> Function() request, {
    required bool auth,
    void Function(String body)? onBody,
  }) async {
    http.Response response;
    try {
      response = await request().timeout(timeout);
    } on ApiException catch (error) {
      if (auth && error.isUnauthorized) onUnauthorized?.call();
      rethrow;
    } on SocketException {
      throw ApiException(ApiException.networkError);
    } on TimeoutException {
      throw ApiException(ApiException.networkError);
    } on http.ClientException {
      throw ApiException(ApiException.networkError);
    } on HandshakeException {
      throw ApiException(ApiException.networkError);
    }

    Map<String, dynamic>? decoded;
    if (response.body.isNotEmpty) {
      try {
        final value = jsonDecode(utf8.decode(response.bodyBytes));
        if (value is Map<String, dynamic>) decoded = value;
      } on FormatException {
        decoded = null;
      }
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (decoded == null) {
        throw ApiException(
          ApiException.invalidResponse,
          statusCode: response.statusCode,
        );
      }
      onBody?.call(utf8.decode(response.bodyBytes));
      return decoded;
    }

    final code = decoded?['error'] is String
        ? decoded!['error'] as String
        : 'HTTP_${response.statusCode}';
    if (auth && response.statusCode == 401) onUnauthorized?.call();
    throw ApiException(
      code,
      statusCode: response.statusCode,
      message: decoded?['message'] as String?,
      body: decoded,
    );
  }
}
