'use strict'
/* eslint no-unused-expressions: "off" */

var expect = require('chai').expect
var dxl = require('@opendxl/dxl-client')
var Response = dxl.Response
var MarClient = require('..').MarClient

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
})
