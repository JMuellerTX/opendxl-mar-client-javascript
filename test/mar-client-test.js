'use strict'
/* eslint no-unused-expressions: "off" */

var expect = require('chai').expect
var dxl = require('@opendxl/dxl-client')
var Response = dxl.Response
var MarClient = require('..').MarClient
var ResultsContext = require('../lib/results-context')

function createFakeDxlClient (responses) {
  var queue = responses.slice()
  return {
    asyncRequest: function (request, callback) {
      var next = queue.shift()
      var response = new Response(request)
      response.payload = Buffer.from(JSON.stringify(next))
      callback(null, response)
    }
  }
}

describe('MarClient', function () {
  it('rejects invalid search ids containing path traversal or URI delimiters', function (done) {
    var badIds = ['../evil', 'a/b', 'a\\b', 'id?x=1', 'id#frag']
    var remaining = badIds.length

    badIds.forEach(function (badId) {
      var dxlClient = createFakeDxlClient([
        { code: 200, body: { id: badId } }
      ])
      var marClient = new MarClient(dxlClient)
      marClient.search([], null, function (err, context) {
        expect(err).to.be.an.instanceof(Error)
        expect(err.message).to.include('Invalid search id')
        expect(context).to.be.undefined
        remaining -= 1
        if (remaining === 0) {
          done()
        }
      })
    })
  })

  it('passes an error to callback when poll status is terminal failure', function (done) {
    var badStatuses = ['ERROR', 'FAILED', 'CANCELLED', 'EXPIRED']
    var remaining = badStatuses.length

    badStatuses.forEach(function (badStatus) {
      var dxlClient = createFakeDxlClient([
        { code: 200, body: { id: 'search-1' } },
        { code: 200, body: {} },
        { code: 200, body: { status: badStatus } }
      ])
      var marClient = new MarClient(dxlClient)
      marClient.search([], null, function (err, context) {
        expect(err).to.be.an.instanceof(Error)
        expect(err.message).to.include('Unexpected MAR search status')
        expect(context).to.be.undefined
        remaining -= 1
        if (remaining === 0) {
          done()
        }
      })
    })
  })

  it('passes an error to callback on malformed or non-object JSON responses', function (done) {
    var payloads = ['not-json', 'null', '[]', JSON.stringify({ code: 500, body: { detail: 'x' } })]
    var remaining = payloads.length

    payloads.forEach(function (raw, idx) {
      var dxlClient = {
        asyncRequest: function (request, callback) {
          var response = new Response(request)
          response.payload = Buffer.from(raw)
          callback(null, response)
        }
      }
      var marClient = new MarClient(dxlClient)
      marClient.search([], null, function (err) {
        expect(err).to.be.an.instanceof(Error)
        if (idx === 3) {
          expect(err.message).to.include('detail')
          expect(err.message).to.not.include('[object Object]')
        }
        remaining -= 1
        if (remaining === 0) {
          done()
        }
      })
    })
  })

  it('validates pollInterval against NaN, Infinity, and non-numbers', function () {
    var marClient = new MarClient({})
    expect(function () { marClient.pollInterval = NaN }).to.throw(RangeError)
    expect(function () { marClient.pollInterval = Infinity }).to.throw(RangeError)
    expect(function () { marClient.pollInterval = '10' }).to.throw(RangeError)
    marClient.pollInterval = 10
    expect(marClient.pollInterval).to.equal(10)
  })

  it('rejects invalid searchId in ResultsContext constructor', function () {
    expect(function () {
      return new ResultsContext({}, '../evil', 0, 0, 0, 0)
    }).to.throw(Error, /Invalid search id/)
  })
})
