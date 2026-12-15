import React from 'react';
import { Alert, Row, Col, Container, TabContent, TabPane, Offcanvas } from 'react-bootstrap';
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { setQueryImportNotice } from '../store/features/progressSlice';

import ReactMap from './map/map';
import RainfallDownloader from './sidebar/downloader'
import LegacyRealtimeRainfallPage from './sidebar/legacy/legacyRealtime'
import ThinkingOverlay from './thinking/thinkingOverlay'

import { RAINFALL_TYPES, CONTEXT_TYPES, SENSOR_TYPES } from '../store/config'

import './layout.css'

/**
* Layout Component. Everything on the page under the Nav: Controls and Map.
*/
const Layout = ({ showQueryControls, onHideQueryControls, onQueryControlsExited }) => {
  const dispatch = useAppDispatch();
  const initMap = useAppSelector((state) => state.initMap);
  const tab = useAppSelector((state) => state.progress.tab);
  const importNotice = useAppSelector((state) => state.progress.queryImportNotice);

  return (
    <div className="layout-root">
      <ThinkingOverlay />

      <Row>
        <Col>
          {/* <ProgressBar /> */}
        </Col>
      </Row>

      <Row className="layout-main-row g-0">
        <Col xs={12} md={7} className="map-column h-100">
          <ReactMap
            activeTab={tab}
            token={initMap.token}
            styleUrl={initMap.styleId}
            latitude={initMap.latitude}
            longitude={initMap.longitude}
            zoom={initMap.zoom}
          />
        </Col>

        <Col md={5} className="sidebar-column">
          <Offcanvas
            id="query-controls"
            className="query-controls-panel"
            responsive="md"
            placement="end"
            show={showQueryControls}
            onHide={onHideQueryControls}
            onExited={onQueryControlsExited}
            restoreFocus={false}
            aria-labelledby="query-controls-title"
          >
            <Offcanvas.Header closeButton className="d-md-none bg-primary text-white">
              <Offcanvas.Title id="query-controls-title">rainfall query</Offcanvas.Title>
            </Offcanvas.Header>
            <Offcanvas.Body>
              <Container className="sidebar mt-3">
                {importNotice && (
                  <Alert
                    variant={importNotice.variant}
                    className="small"
                    role="status"
                    dismissible
                    onClose={() => dispatch(setQueryImportNotice(null))}
                  >
                    {importNotice.message}
                  </Alert>
                )}
                {/* <TabContainer
                  defaultActiveKey={CONTEXT_TYPES.legacyRealtime}
                  id="rainfall-data-type-tabs"
                  mountOnEnter={true}
                  onSelect={switchContext}
                > */}
                <TabContent>
                  <TabPane
                    active={tab === CONTEXT_TYPES.legacyRealtime}
                    eventKey={CONTEXT_TYPES.legacyRealtime}
                    title="Real-Time Rainfall"
                  >
                    <LegacyRealtimeRainfallPage />
                    <RainfallDownloader
                      contextType={CONTEXT_TYPES.legacyRealtime}
                      rainfallDataType={RAINFALL_TYPES.realtime}
                      rainfallSensorTypes={[SENSOR_TYPES.gauge, SENSOR_TYPES.pixel]}
                    />
                  </TabPane>
                  <TabPane
                    active={tab === CONTEXT_TYPES.legacyGauge}
                    eventKey={CONTEXT_TYPES.legacyGauge}
                    title="Historical Rain Gauge"
                  >
                    <h1 className="data-type-header">Get Historical Rain Gauge Data</h1>
                    <p>Download historic rain gauge data, which has been through a QA/QC process with ALCOSAN and 3RWW, during which any data errors caused by the gauge hardware have been addressed.</p>
                    <RainfallDownloader
                      contextType={CONTEXT_TYPES.legacyGauge}
                      rainfallDataType={RAINFALL_TYPES.historic}
                      rainfallSensorTypes={[SENSOR_TYPES.gauge]}
                    />
                  </TabPane>
                  <TabPane
                    active={tab === CONTEXT_TYPES.legacyGarr}
                    eventKey={CONTEXT_TYPES.legacyGarr}
                    title="Calibrated Radar Rainfall"
                  >
                    <h1 className="data-type-header">Get Calibrated Radar Rainfall Data</h1>
                    <p>Download calibrated radar rainfall data, which is NEXRAD radar rainfall data adjusted using 3RWW's rain gauge network. Calibration is performed by <a href="https://www.vieuxinc.com/" target="_blank">Vieux Associates</a>.</p>
                    {/* <Alert variant='warning'>
                      <strong>Please note:</strong> We are currently migrating historic calibrated radar rainfall data to a new database; consequently you may find that rainfall data downloaded here for dates prior to July 2020 will be incomplete.
                    </Alert> */}
                    <RainfallDownloader
                      contextType={CONTEXT_TYPES.legacyGarr}
                      rainfallDataType={RAINFALL_TYPES.historic}
                      rainfallSensorTypes={[SENSOR_TYPES.pixel]}
                    />
                  </TabPane>
                </TabContent>
                {/* </TabContainer> */}
              </Container>
            </Offcanvas.Body>
          </Offcanvas>
        </Col>
      </Row>
    </div>
    // </Container>
  );
};

export default Layout;
