/*  7. Honorarium List */
import { useEffect, useMemo, useState } from 'react'
import { Grid, GridColumn, GridDataStateChangeEvent } from '@progress/kendo-react-grid'
import { process, State } from '@progress/kendo-data-query'
import jsPDF from 'jspdf'
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { DropDownList } from '@progress/kendo-react-dropdowns'
import { Dialog, DialogActionsBar } from '@progress/kendo-react-dialogs'
import { useGetHonorariumList } from '../../apiclient/report/use-get-honorarium-list'
import { useGetBmcs } from '../../apiclient/master/use-get-bmcs'
import type { Honorarium } from '../../models/Report/Honorarium'
import type Bmc from '../../models/masters/Bmc'

interface HonorariumGridRow {
  serialNo: number
  bmc: string
  fatSnf: string
  litre: number
  ts: number
  rate: number
  amount: number
  mbrt: number
  type: string
}

const ALL_BMC: Bmc = {
  bmcId: 0,
  name: '-All-',
}
const formatDate = (date: Date | null): string => {
  if (!date) {
    return ''
  }

  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()

  return `${year}-${month}-${day}`
}

const formatPdfHeaderDate = (date: Date | null): string => {
  if (!date) {
    return ''
  }

  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()

  return `${day}-${month}-${year}`
}

const getQualityRangeTitle = (type: string): string => {
  switch (type) {
    case '1':
      return 'I.QUALITY RANGE MBRT 2.0Hrs & BELOW'
    case '2':
      return 'II.QUALITY RANGE MBRT 2.0 to 3.0Hrs'
    case '3':
      return 'III.QUALITY RANGE MBRT ABOVE 3.0Hrs'
    default:
      return ''
  }
}

// PDF export: same layout as the MVC HonorariumList (jsPDF). One page per BMC:
// title, quality-range tables with totals, grand total, then the 4 certification points.
const PDF_ROW_HEIGHT = 7
const PDF_BOTTOM_LIMIT = 272
const PDF_PAGE_NUMBER_Y = 290

type PdfCell = { text: string; x: number; align: 'left' | 'right' }

const buildHonorariumPdf = (rows: HonorariumGridRow[], fromText: string, toText: string): jsPDF => {
  const doc = new jsPDF('p', 'mm', 'a4')

  const pageW = 210
  const marginL = 10
  const marginR = 10
  const tableW = pageW - marginL - marginR

  const col = {
    sno: marginL,
    fatsnf: marginL + 12,
    litres: marginL + 110,
    ts: marginL + 128,
    rate: marginL + 143,
    amount: marginL + 158,
    end: pageW - marginR,
  }
  const dividers = [col.fatsnf, col.litres, col.ts, col.rate, col.amount, col.end - 17]

  let y = 10
  let pageNum = 1

  const setFont = (bold: boolean, size: number) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
  }

  const addPageNumber = () => {
    setFont(false, 8)
    doc.text(`Page: ${pageNum}`, pageW - marginR, PDF_PAGE_NUMBER_Y, { align: 'right' })
  }

  const newPage = () => {
    addPageNumber()
    doc.addPage()
    pageNum++
    y = 10
  }

  const checkPage = (needed = PDF_ROW_HEIGHT) => {
    if (y + needed > PDF_BOTTOM_LIMIT) {
      newPage()
    }
  }

  const drawRow = (cells: PdfCell[], isBold: boolean, fillGray: boolean) => {
    if (fillGray) {
      doc.setFillColor(230, 230, 230)
      doc.rect(marginL, y - 5.5, tableW, PDF_ROW_HEIGHT, 'F')
    }
    doc.setDrawColor(0)
    doc.setLineWidth(0.2)
    doc.rect(marginL, y - 5.5, tableW, PDF_ROW_HEIGHT)
    dividers.forEach((xd) => doc.line(xd, y - 5.5, xd, y - 5.5 + PDF_ROW_HEIGHT))
    setFont(isBold, 9)
    cells.forEach((cell) => {
      if (cell.align === 'right') {
        doc.text(cell.text, cell.x - 1, y, { align: 'right' })
      } else {
        doc.text(cell.text, cell.x + 1, y)
      }
    })
    y += PDF_ROW_HEIGHT
  }

  const drawTableHeader = () => {
    drawRow(
      [
        { text: 'S.No', x: col.sno, align: 'left' },
        { text: 'Fat & Snf', x: col.fatsnf, align: 'left' },
        { text: 'Litres', x: col.litres, align: 'right' },
        { text: 'TS %', x: col.ts, align: 'right' },
        { text: 'Rate', x: col.rate, align: 'right' },
        { text: 'Amount', x: col.amount, align: 'right' },
        { text: 'Mbrt', x: col.end, align: 'right' },
      ],
      true,
      true
    )
  }

  const drawPageHeader = (bmcName: string) => {
    setFont(true, 12)
    doc.text('THE TIRUPUR DISTRICT CO-OP MILK PRODUCERS UNION LTD', pageW / 2, y, { align: 'center' })
    y += 6
    setFont(false, 9)
    doc.text(`HONORARIUM FOR THE PERIOD ${fromText}  --  ${toText}`, marginL, y)
    y += 5
    doc.text(`BMC NAME : ${bmcName}`, marginL, y)
    y += 7
  }

  const drawSignBlock = (leftLabel: string, rightLabel: string) => {
    checkPage(18)
    setFont(true, 9)
    doc.text(leftLabel, marginL + 5, y)
    doc.text(rightLabel, marginL + 90, y)
    y += 10
    doc.setLineWidth(0.3)
    doc.line(marginL + 5, y, marginL + 75, y)
    doc.line(marginL + 90, y, pageW - marginR - 5, y)
    y += 8
  }

  const drawFooter = () => {
    y += 10
    checkPage(90)

    setFont(false, 9)
    doc.text('1.Certified that total Quantity received  mentioned above for the period', marginL, y)
    y += 3
    doc.text(`from ${fromText}  to  ${toText} is verified and correct.`, marginL, y)
    y += 5
    drawSignBlock('AGM (Dairy)', 'DGM (Production)')

    setFont(false, 9)
    doc.text('2.Certified that  Fat%,SNF% and MBRT of milk received for the period', marginL, y)
    y += 3
    doc.text(`from ${fromText}  to  ${toText} is verified and correct.`, marginL, y)
    y += 5
    drawSignBlock('MANAGER (QC)', 'AGM (QC)')

    setFont(false, 9)
    doc.text('3.Certified that necessary entries were made in the BMC Honorarium Register', marginL, y)
    y += 3
    doc.text('at Page No.__________  maintained at P&I section.', marginL, y)
    y += 5
    drawSignBlock('AGM (P&I)', 'DGM (P&I)')

    setFont(false, 9)
    doc.text('4.Certified that Honorarium Rs.182 settled as  per commissioner order', marginL, y)
    y += 3
    doc.text(`Ref: R.C.No.6641/V2/2018 Dt.14.03.2024 for the period  from ${fromText}  to  ${toText}.`, marginL, y)
    y += 5
    drawSignBlock('MANAGER (ACCTS)', 'DGM (FINANCE)')
  }

  // Group rows: BMC (in data order) -> quality type (ascending)
  const bmcGroups = new Map<string, Map<string, HonorariumGridRow[]>>()
  rows.forEach((row) => {
    const bmc = row.bmc || '-'
    if (!bmcGroups.has(bmc)) {
      bmcGroups.set(bmc, new Map())
    }
    const types = bmcGroups.get(bmc)!
    const type = row.type || '-'
    if (!types.has(type)) {
      types.set(type, [])
    }
    types.get(type)!.push(row)
  })

  let isFirstBmc = true
  bmcGroups.forEach((types, bmc) => {
    if (!isFirstBmc) {
      newPage()
    }
    isFirstBmc = false

    drawPageHeader(bmc)

    let grandLitre = 0
    let grandAmount = 0
    const typeKeys = Array.from(types.keys()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

    typeKeys.forEach((type) => {
      const typeRows = types.get(type)!
      const totalLitre = typeRows.reduce((sum, row) => sum + row.litre, 0)
      const totalAmount = typeRows.reduce((sum, row) => sum + row.amount, 0)

      checkPage(PDF_ROW_HEIGHT * 4)
      y += 3
      setFont(true, 9)
      doc.text(getQualityRangeTitle(type) || 'UNKNOWN', marginL, y)
      y += 8

      drawTableHeader()

      typeRows.forEach((row, index) => {
        checkPage()
        drawRow(
          [
            { text: String(index + 1), x: col.sno, align: 'left' },
            { text: row.fatSnf, x: col.fatsnf, align: 'left' },
            { text: row.litre.toFixed(1), x: col.litres, align: 'right' },
            { text: row.ts.toFixed(1), x: col.ts, align: 'right' },
            { text: row.rate.toFixed(2), x: col.rate, align: 'right' },
            { text: row.amount.toFixed(2), x: col.amount, align: 'right' },
            { text: String(row.mbrt), x: col.end, align: 'right' },
          ],
          false,
          false
        )
      })

      checkPage()
      drawRow(
        [
          { text: 'Total :', x: col.sno, align: 'left' },
          { text: '', x: col.fatsnf, align: 'left' },
          { text: totalLitre.toFixed(1), x: col.litres, align: 'right' },
          { text: '', x: col.ts, align: 'right' },
          { text: '', x: col.rate, align: 'right' },
          { text: totalAmount.toFixed(2), x: col.amount, align: 'right' },
          { text: '', x: col.end, align: 'right' },
        ],
        true,
        true
      )

      grandLitre += totalLitre
      grandAmount += totalAmount
    })

    checkPage()
    drawRow(
      [
        { text: 'Grand Total :', x: col.sno, align: 'left' },
        { text: '', x: col.fatsnf, align: 'left' },
        { text: grandLitre.toFixed(1), x: col.litres, align: 'right' },
        { text: '', x: col.ts, align: 'right' },
        { text: '', x: col.rate, align: 'right' },
        { text: grandAmount.toFixed(2), x: col.amount, align: 'right' },
        { text: '', x: col.end, align: 'right' },
      ],
      true,
      true
    )

    drawFooter()
  })

  addPageNumber()
  return doc
}

const calculateRow = (item: Honorarium, serialNo: number): HonorariumGridRow => {
  return {
    serialNo,
    bmc: `${item.bmcCode ?? ''}-${item.bmcName ?? ''}`,
    fatSnf: item.description ?? '',
    litre: Number(Number(item.litre ?? 0).toFixed(1)),
    ts: Number(Number(item.ts ?? 0).toFixed(1)),
    rate: Number(Number(item.rate ?? 0).toFixed(2)),
    amount: Number(Number(item.amount ?? 0).toFixed(2)),
    mbrt: Number(item.mbrt ?? 0),
    type: item.typ ?? '',
  }
}
export function HonorariumListPage() {
  const [selectedFromDate, setSelectedFromDate] = useState<Date | null>(
    new Date()
  )
  const [selectedToDate, setSelectedToDate] = useState<Date | null>(
    new Date()
  )

  const [selectedBmc, setSelectedBmc] = useState<Bmc>(ALL_BMC)
  const [committedFilters, setCommittedFilters] = useState<{
    fromDate: string
    toDate: string
    bmcId: number
  } | null>(null)

  const [showNoDataDialog, setShowNoDataDialog] = useState(false)
  const { data: bmcList = [] } = useGetBmcs()
  const bmcs = useMemo(() => [ALL_BMC, ...bmcList], [bmcList])

  const {
    data: result = [],
    isLoading,
    error,
  } = useGetHonorariumList({
    variables: committedFilters ?? { fromDate: '', toDate: '', bmcId: 0 },
    enabled: committedFilters !== null,
  })

  const gridData = useMemo<HonorariumGridRow[]>(() => {
    if (!result || result.length === 0) {
      return []
    }

    return result.map((item, index) => calculateRow(item, index + 1))
  }, [result])

  const [dataState, setDataState] = useState<State>({ skip: 0, take: 10 })

  useEffect(() => {
    setDataState((prev) => (prev.skip === 0 ? prev : { ...prev, skip: 0 }))
  }, [gridData.length])

  useEffect(() => {
    if (committedFilters && !isLoading && !error && gridData.length === 0) {
      setShowNoDataDialog(true)
    }
  }, [committedFilters, isLoading, error, gridData])

  const pagedResult = process(gridData, dataState)

  const totals = useMemo(() => {
    return gridData.reduce(
      (total, row) => {
        total.litre += row.litre
        total.ts += row.ts
        total.rate += row.rate
        total.amount += row.amount

        return total
      },
      {
        litre: 0,
        ts: 0,
        rate: 0,
        amount: 0,
      }
    )
  }, [gridData])

  const handleGenerate = () => {
    if (!selectedFromDate || !selectedToDate) {
      window.alert('Please Select Date')
      return
    }

    if (selectedFromDate > selectedToDate) {
      window.alert('Fromdate cannot be greater than Todate')
      return
    }

    setCommittedFilters({
      fromDate: formatDate(selectedFromDate),
      toDate: formatDate(selectedToDate),
      bmcId: selectedBmc?.bmcId ?? 0,
    })
  }

  const handlePDFExport = () => {
    if (gridData.length === 0) {
      return
    }

    const doc = buildHonorariumPdf(
      gridData,
      formatPdfHeaderDate(selectedFromDate) || '-',
      formatPdfHeaderDate(selectedToDate) || '-'
    )
    doc.save(`HonorariumList_${committedFilters?.fromDate ?? ''}_${committedFilters?.toDate ?? ''}.pdf`)
  }

  return (
    <div style={{ padding: '20px' }}>
      <h3
        style={{
          textAlign: 'center',
          marginBottom: '25px',
        }}
      >
        7. Honorarium List
      </h3>

      {/* Filter section */}
      <div
        style={{
          padding: '15px',
          marginBottom: '20px',
          borderRadius: '5px',
          background: '#eeeeee',
          overflowX: 'auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'end',
            gap: '25px',
            flexWrap: 'nowrap',
          }}
        >
          {/* From Date */}
          <div style={{ flexShrink: 0, width: '200px' }}>
            <label
              style={{
                display: 'block',
                marginBottom: '5px',
                fontWeight: 500,
              }}
            >
              From Date *
            </label>

         <DatePicker
                className="bmcWiseAckDatePicker"
                wrapperClassName="bmcWiseAckDatePickerWrapper"
                selected={selectedFromDate}
                placeholderText="From"
                dateFormat="dd-MM-yyyy"
                popperPlacement="bottom-start"
                portalId="root-portal"
                onChange={(date: Date | null) => setSelectedFromDate(date)}
              />
          </div>

          {/* To Date */}
          <div style={{ flexShrink: 0, width: '200px' }}>
            <label
              style={{
                display: 'block',
                marginBottom: '5px',
                fontWeight: 500,
              }}
            >
              To Date *
            </label>

             <DatePicker
                className="bmcWiseAckDatePicker"
                wrapperClassName="bmcWiseAckDatePickerWrapper"
                selected={selectedToDate}
                placeholderText="To"
                dateFormat="dd-MM-yyyy"
                popperPlacement="bottom-start"
                portalId="root-portal"
                onChange={(date: Date | null) => setSelectedToDate(date)}
              />
          </div>

          {/* BMC */}
          <div style={{ flexShrink: 0, width: '250px' }}>
            <label
              style={{
                display: 'block',
                marginBottom: '5px',
                fontWeight: 500,
              }}
            >
              BMC *
            </label>

            <DropDownList
              data={bmcs}
              textField="name"
              dataItemKey="bmcId"
              value={selectedBmc}
              onChange={(event) => setSelectedBmc(event.value)}
              className="honorariumListBmc"
              style={{
                width: '100%',
                height: '35px',
              }}
            />
          </div>

          {/* Generate */}
          <div style={{ flexShrink: 0 }}>
            <button
              type="button"
              className="k-button k-button-md k-rounded-md k-button-solid k-button-solid-success"
              onClick={handleGenerate}
              style={{ height: '35px' }}
            >
              Generate
            </button>
          </div>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          gap: '10px',
          marginBottom: '15px',
        }}
      >
        <button
          type="button"
          className="k-button k-button-md k-rounded-md k-button-solid k-button-solid-info"
          onClick={handlePDFExport}
          disabled={gridData.length === 0}
        >
          PDF
        </button>
      </div>

      {/* Loading */}
      {isLoading && <div style={{marginBottom: '10px'}}>Loading...</div>}

      {/* Error */}
      {error && (
        <div
          style={{
            marginBottom: '10px',
            color: 'red',
          }}
        >
          Failed to load report.
        </div>
      )}

      {/* No data */}
      {showNoDataDialog && (
        <Dialog
          title="No Data"
          onClose={() => setShowNoDataDialog(false)}
          width={600}
          style={{ justifyContent: 'flex-start', paddingTop: 40 }}
        >
          <p>No Data Found</p>
          <DialogActionsBar layout="end">
            <button
              type="button"
              className="k-button k-button-sm k-rounded-md k-button-solid k-button-solid-primary"
              style={{ backgroundColor: '#0d6efd', borderColor: '#0d6efd', color: '#fff' }}
              onClick={() => setShowNoDataDialog(false)}
            >
              OK
            </button>
          </DialogActionsBar>
        </Dialog>
      )}

      <Grid
        data={pagedResult}
        {...dataState}
        onDataStateChange={(event: GridDataStateChangeEvent) => setDataState(event.dataState)}
        sortable
        pageable={{ buttonCount: 5, pageSizes: [10, 20, 50], info: true }}
        className="honorariumListGrid"
        style={{
          width: '100%',
        }}
      >
        <GridColumn field="serialNo" title="S.No" width="80px"  headerClassName="text-center fw-bold" />
        <GridColumn field="bmc" title="BmcId" width="250px"  headerClassName="text-center fw-bold"/>
        <GridColumn field="fatSnf"title="Fat & Snf"width="150px" headerClassName="text-center fw-bold"
          cells={{
            footerCell: () => <td style={{ fontWeight: 'bold' }}>Total</td>,
          }}
        />
        <GridColumn field="litre"title="Litres"width="100px"headerClassName="text-center fw-bold"format="{0:n1}"
          cells={{
            footerCell: () => (
              <td style={{ fontWeight: 'bold', textAlign: 'right' }}>
                {totals.litre.toFixed(1)}
              </td>
            ),
          }}
        />
        <GridColumn field="ts" title="TS %" width="90px" headerClassName="text-center fw-bold" format="{0:n1}"
          cells={{
            footerCell: () => (
              <td style={{ fontWeight: 'bold', textAlign: 'right' }}>
                {totals.ts.toFixed(1)}
              </td>
            ),
          }}
        />
        <GridColumn field="rate" title="Rate" width="90px" headerClassName="text-center fw-bold"
          format="{0:n2}"
          cells={{
            footerCell: () => (
              <td style={{ fontWeight: 'bold', textAlign: 'right' }}>
                {totals.rate.toFixed(2)}
              </td>
            ),
          }}
        />

        <GridColumn field="amount" title="Amt" width="100px" headerClassName="text-center fw-bold" format="{0:n2}"
          cells={{
            footerCell: () => (
              <td style={{ fontWeight: 'bold', textAlign: 'right' }}>
                {totals.amount.toFixed(2)}
              </td>
            ),
          }}
        />

        <GridColumn field="mbrt" title="Mbrt" width="90px"  headerClassName="text-center fw-bold"/>
      </Grid>

    </div>
  )
}
